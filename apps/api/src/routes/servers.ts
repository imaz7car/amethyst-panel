import { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { prisma } from '../index';
import { authenticate } from './auth';

const createServerSchema = z.object({
  name: z.string().min(1).max(64),
  description: z.string().optional(),
  nodeId: z.string().uuid(),
  version: z.string(),
  type: z.enum(['VANILLA', 'PAPER', 'SPIGOT', 'BUKKIT', 'FORGE', 'FABRIC', 'PURPUR']),
  memory: z.number().min(512).max(65536),
  cpu: z.number().min(50).max(400),
  disk: z.number().min(1024).max(1000000),
});

export async function serverRoutes(fastify: FastifyInstance) {
  fastify.addHook('onRequest', authenticate);

  // Get all servers for current user
  fastify.get('/', async (request: FastifyRequest & { user: any }) => {
    const servers = await prisma.server.findMany({
      where: { userId: request.user.userId },
      include: {
        node: {
          select: {
            id: true,
            name: true,
            isOnline: true,
          }
        }
      },
      orderBy: { createdAt: 'desc' },
    });

    return { servers };
  });

  // Create server
  fastify.post('/', async (request: FastifyRequest & { user: any }, reply) => {
    try {
      const body = createServerSchema.parse(request.body);

      // Verify node exists
      const node = await prisma.node.findUnique({
        where: { id: body.nodeId },
      });

      if (!node) {
        return reply.status(404).send({ error: 'Node not found' });
      }

      // Generate unique data path
      const dataPath = `/var/lib/amethyst/servers/${Date.now()}_${body.name.replace(/\s+/g, '_').toLowerCase()}`;
      
      // Find available port (simplified - in production scan for available ports)
      const port = 25565 + Math.floor(Math.random() * 1000);

      const server = await prisma.server.create({
        data: {
          ...body,
          userId: request.user.userId,
          dataPath,
          port,
          status: 'INSTALLING',
          isInstalling: true,
        },
        include: {
          node: {
            select: {
              id: true,
              name: true,
            }
          }
        }
      });

      // TODO: Trigger installation on agent

      return { server };
    } catch (error) {
      if (error instanceof z.ZodError) {
        return reply.status(400).send({ error: error.errors });
      }
      throw error;
    }
  });

  // Get server by ID
  fastify.get('/:id', async (request: FastifyRequest & { user: any, params: { id: string } }, reply) => {
    const { id } = request.params;

    const server = await prisma.server.findFirst({
      where: { 
        id,
        userId: request.user.userId 
      },
      include: {
        node: true,
        backups: {
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        auditLogs: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: {
            user: {
              select: {
                username: true,
              }
            }
          }
        }
      },
    });

    if (!server) {
      return reply.status(404).send({ error: 'Server not found' });
    }

    return { server };
  });

  // Control server (start, stop, restart, kill)
  fastify.post('/:id/control', async (request: FastifyRequest & { user: any, params: { id: string }, body: { action: string } }, reply) => {
    const { id } = request.params;
    const { action } = request.body;

    const server = await prisma.server.findFirst({
      where: { 
        id,
        userId: request.user.userId 
      },
      include: { node: true },
    });

    if (!server) {
      return reply.status(404).send({ error: 'Server not found' });
    }

    if (!['start', 'stop', 'restart', 'kill'].includes(action)) {
      return reply.status(400).send({ error: 'Invalid action' });
    }

    // TODO: Send command to agent

    // Update status
    let newStatus = server.status;
    if (action === 'start') newStatus = 'STARTING';
    if (action === 'stop') newStatus = 'STOPPING';
    if (action === 'kill') newStatus = 'OFFLINE';
    if (action === 'restart') newStatus = 'STARTING';

    await prisma.server.update({
      where: { id },
      data: { status: newStatus },
    });

    // Log activity
    await prisma.auditLog.create({
      data: {
        userId: request.user.userId,
        serverId: id,
        action: `server_${action}`,
        details: { serverName: server.name },
      },
    });

    return { success: true, status: newStatus };
  });

  // Send command to console
  fastify.post('/:id/command', async (request: FastifyRequest & { user: any, params: { id: string }, body: { command: string } }, reply) => {
    const { id } = request.params;
    const { command } = request.body;

    const server = await prisma.server.findFirst({
      where: { 
        id,
        userId: request.user.userId 
      },
      include: { node: true },
    });

    if (!server) {
      return reply.status(404).send({ error: 'Server not found' });
    }

    if (server.status !== 'RUNNING') {
      return reply.status(400).send({ error: 'Server is not running' });
    }

    // TODO: Send command via agent

    return { success: true };
  });

  // Get server stats
  fastify.get('/:id/stats', async (request: FastifyRequest & { user: any, params: { id: string } }, reply) => {
    const { id } = request.params;

    const server = await prisma.server.findFirst({
      where: { 
        id,
        userId: request.user.userId 
      },
    });

    if (!server) {
      return reply.status(404).send({ error: 'Server not found' });
    }

    // TODO: Get real stats from agent
    return {
      stats: {
        cpu: 0,
        memory: 0,
        memoryLimit: server.memory,
        disk: 0,
        diskLimit: server.disk,
        players: 0,
        maxPlayers: 20,
        tps: 20,
      }
    };
  });

  // Delete server
  fastify.delete('/:id', async (request: FastifyRequest & { user: any, params: { id: string } }, reply) => {
    const { id } = request.params;

    const server = await prisma.server.findFirst({
      where: { 
        id,
        userId: request.user.userId 
      },
    });

    if (!server) {
      return reply.status(404).send({ error: 'Server not found' });
    }

    if (server.status === 'RUNNING') {
      return reply.status(400).send({ error: 'Server must be stopped before deletion' });
    }

    await prisma.server.delete({
      where: { id },
    });

    return { success: true };
  });
}
