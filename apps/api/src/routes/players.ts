import { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { prisma, redis } from '../index';
import Docker from 'dockerode';

const docker = new Docker();

// Execute command in Minecraft server container
async function executeMinecraftCommand(serverId: string, command: string): Promise<string> {
  try {
    const containerName = `amethyst-server-${serverId}`;
    const container = docker.getContainer(containerName);
    
    const exec = await container.exec({
      Cmd: ['rcon-cli', command],
      AttachStdout: true,
      AttachStderr: true,
    });
    
    const stream = await exec.start({ hijack: true, stdin: false });
    
    return new Promise((resolve, reject) => {
      let output = '';
      stream.on('data', (data: Buffer) => {
        output += data.toString();
      });
      stream.on('end', () => resolve(output));
      stream.on('error', reject);
    });
  } catch (error) {
    console.error('Failed to execute command:', error);
    throw error;
  }
}

// Parse player list from /list command
async function getPlayerList(serverId: string) {
  try {
    const output = await executeMinecraftCommand(serverId, 'list');
    // Parse: "There are X of a max Y players online: player1, player2"
    const match = output.match(/There are (\d+) of a max (\d+) players online:?(.*)/);
    if (match) {
      const count = parseInt(match[1]);
      const max = parseInt(match[2]);
      const names = match[3].trim().split(', ').filter(n => n);
      return { count, max, players: names };
    }
    return { count: 0, max: 20, players: [] };
  } catch (error) {
    return { count: 0, max: 20, players: [] };
  }
}

// Parse banned players
async function getBannedPlayers(serverId: string) {
  try {
    const output = await executeMinecraftCommand(serverId, 'banlist');
    const lines = output.split('\n');
    const banned: Array<{ name: string; reason?: string; expires?: string }> = [];
    
    for (const line of lines) {
      // Parse: "player1: reason (expires: date)" or "There are X banned players"
      if (line.includes(':') && !line.includes('There are')) {
        const parts = line.split(':');
        if (parts.length >= 2) {
          banned.push({
            name: parts[0].trim(),
            reason: parts[1]?.split('(')[0]?.trim(),
          });
        }
      }
    }
    return banned;
  } catch (error) {
    return [];
  }
}

// Parse whitelist
async function getWhitelistedPlayers(serverId: string) {
  try {
    const output = await executeMinecraftCommand(serverId, 'whitelist list');
    const match = output.match(/whitelist:?(.*)/i);
    if (match) {
      return match[1].trim().split(', ').filter(n => n);
    }
    return [];
  } catch (error) {
    return [];
  }
}

// Check for plugins
async function detectPlugins(serverId: string) {
  const plugins: Array<{ name: string; version?: string; enabled: boolean }> = [];
  
  try {
    // Try to get plugin list via console
    const output = await executeMinecraftCommand(serverId, 'plugins');
    const lines = output.split('\n');
    
    for (const line of lines) {
      // Parse: "PluginName v1.0.0" or "[PluginName]"
      const match = line.match(/(\w+)\s+v?([\d.]+)?/);
      if (match) {
        plugins.push({
          name: match[1],
          version: match[2],
          enabled: !line.includes('disabled'),
        });
      }
    }
  } catch (error) {
    // Plugins command might not work, try reading plugins folder
  }
  
  return plugins;
}

export async function playerRoutes(fastify: FastifyInstance) {
  
  // Get player list
  fastify.get('/:id/players', async (request: FastifyRequest & { user: any, params: { id: string } }, reply) => {
    const { id } = request.params;
    
    const server = await prisma.server.findFirst({
      where: { id, userId: request.user.userId },
    });

    if (!server) {
      return reply.status(404).send({ error: 'Server not found' });
    }

    if (server.status !== 'RUNNING') {
      return reply.status(400).send({ error: 'Server is not running' });
    }

    try {
      const playerData = await getPlayerList(id);
      const banned = await getBannedPlayers(id);
      const whitelisted = await getWhitelistedPlayers(id);
      
      // Cache the data
      await prisma.server.update({
        where: { id },
        data: {
          playerCount: playerData.count,
          maxPlayers: playerData.max,
          playerList: JSON.stringify(playerData.players),
        },
      });

      return {
        online: playerData.players.map(name => ({
          name,
          isOp: false, // TODO: Check ops.json
          isWhitelisted: whitelisted.includes(name),
        })),
        banned,
        whitelisted,
        count: playerData.count,
        max: playerData.max,
      };
    } catch (error) {
      return reply.status(500).send({ error: 'Failed to get player list' });
    }
  });

  // Kick player
  fastify.post('/:id/players/:playerName/kick', async (request: FastifyRequest & { user: any, params: { id: string, playerName: string }, body: { reason?: string } }, reply) => {
    const { id, playerName } = request.params;
    const { reason = 'Kicked by admin' } = request.body;

    const server = await prisma.server.findFirst({
      where: { id, userId: request.user.userId },
    });

    if (!server) {
      return reply.status(404).send({ error: 'Server not found' });
    }

    try {
      await executeMinecraftCommand(id, `kick ${playerName} ${reason}`);
      
      await prisma.auditLog.create({
        data: {
          userId: request.user.userId,
          serverId: id,
          action: 'player_kick',
          details: { playerName, reason },
        },
      });

      return { success: true, message: `Kicked ${playerName}` };
    } catch (error) {
      return reply.status(500).send({ error: 'Failed to kick player' });
    }
  });

  // Ban player
  fastify.post('/:id/players/:playerName/ban', async (request: FastifyRequest & { user: any, params: { id: string, playerName: string }, body: { reason?: string } }, reply) => {
    const { id, playerName } = request.params;
    const { reason = 'Banned by admin' } = request.body;

    const server = await prisma.server.findFirst({
      where: { id, userId: request.user.userId },
    });

    if (!server) {
      return reply.status(404).send({ error: 'Server not found' });
    }

    try {
      await executeMinecraftCommand(id, `ban ${playerName} ${reason}`);
      
      await prisma.auditLog.create({
        data: {
          userId: request.user.userId,
          serverId: id,
          action: 'player_ban',
          details: { playerName, reason },
        },
      });

      return { success: true, message: `Banned ${playerName}` };
    } catch (error) {
      return reply.status(500).send({ error: 'Failed to ban player' });
    }
  });

  // Pardon (unban) player
  fastify.post('/:id/players/:playerName/pardon', async (request: FastifyRequest & { user: any, params: { id: string, playerName: string } }, reply) => {
    const { id, playerName } = request.params;

    const server = await prisma.server.findFirst({
      where: { id, userId: request.user.userId },
    });

    if (!server) {
      return reply.status(404).send({ error: 'Server not found' });
    }

    try {
      await executeMinecraftCommand(id, `pardon ${playerName}`);
      
      await prisma.auditLog.create({
        data: {
          userId: request.user.userId,
          serverId: id,
          action: 'player_pardon',
          details: { playerName },
        },
      });

      return { success: true, message: `Pardoned ${playerName}` };
    } catch (error) {
      return reply.status(500).send({ error: 'Failed to pardon player' });
    }
  });

  // OP player
  fastify.post('/:id/players/:playerName/op', async (request: FastifyRequest & { user: any, params: { id: string, playerName: string } }, reply) => {
    const { id, playerName } = request.params;

    const server = await prisma.server.findFirst({
      where: { id, userId: request.user.userId },
    });

    if (!server) {
      return reply.status(404).send({ error: 'Server not found' });
    }

    try {
      await executeMinecraftCommand(id, `op ${playerName}`);
      
      await prisma.auditLog.create({
        data: {
          userId: request.user.userId,
          serverId: id,
          action: 'player_op',
          details: { playerName },
        },
      });

      return { success: true, message: `Opped ${playerName}` };
    } catch (error) {
      return reply.status(500).send({ error: 'Failed to op player' });
    }
  });

  // DeOP player
  fastify.post('/:id/players/:playerName/deop', async (request: FastifyRequest & { user: any, params: { id: string, playerName: string } }, reply) => {
    const { id, playerName } = request.params;

    const server = await prisma.server.findFirst({
      where: { id, userId: request.user.userId },
    });

    if (!server) {
      return reply.status(404).send({ error: 'Server not found' });
    }

    try {
      await executeMinecraftCommand(id, `deop ${playerName}`);
      
      await prisma.auditLog.create({
        data: {
          userId: request.user.userId,
          serverId: id,
          action: 'player_deop',
          details: { playerName },
        },
      });

      return { success: true, message: `De-opped ${playerName}` };
    } catch (error) {
      return reply.status(500).send({ error: 'Failed to deop player' });
    }
  });

  // Add to whitelist
  fastify.post('/:id/players/:playerName/whitelist', async (request: FastifyRequest & { user: any, params: { id: string, playerName: string } }, reply) => {
    const { id, playerName } = request.params;

    const server = await prisma.server.findFirst({
      where: { id, userId: request.user.userId },
    });

    if (!server) {
      return reply.status(404).send({ error: 'Server not found' });
    }

    try {
      await executeMinecraftCommand(id, `whitelist add ${playerName}`);
      
      await prisma.auditLog.create({
        data: {
          userId: request.user.userId,
          serverId: id,
          action: 'player_whitelist_add',
          details: { playerName },
        },
      });

      return { success: true, message: `Added ${playerName} to whitelist` };
    } catch (error) {
      return reply.status(500).send({ error: 'Failed to whitelist player' });
    }
  });

  // Remove from whitelist
  fastify.delete('/:id/players/:playerName/whitelist', async (request: FastifyRequest & { user: any, params: { id: string, playerName: string } }, reply) => {
    const { id, playerName } = request.params;

    const server = await prisma.server.findFirst({
      where: { id, userId: request.user.userId },
    });

    if (!server) {
      return reply.status(404).send({ error: 'Server not found' });
    }

    try {
      await executeMinecraftCommand(id, `whitelist remove ${playerName}`);
      
      await prisma.auditLog.create({
        data: {
          userId: request.user.userId,
          serverId: id,
          action: 'player_whitelist_remove',
          details: { playerName },
        },
      });

      return { success: true, message: `Removed ${playerName} from whitelist` };
    } catch (error) {
      return reply.status(500).send({ error: 'Failed to remove from whitelist' });
    }
  });

  // Get server plugins
  fastify.get('/:id/plugins', async (request: FastifyRequest & { user: any, params: { id: string } }, reply) => {
    const { id } = request.params;
    
    const server = await prisma.server.findFirst({
      where: { id, userId: request.user.userId },
    });

    if (!server) {
      return reply.status(404).send({ error: 'Server not found' });
    }

    try {
      const plugins = await detectPlugins(id);
      
      // Update cached plugins
      await prisma.server.update({
        where: { id },
        data: { plugins: JSON.stringify(plugins) },
      });

      return { plugins };
    } catch (error) {
      return reply.status(500).send({ error: 'Failed to get plugins' });
    }
  });
}
