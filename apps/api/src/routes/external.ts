import { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { prisma } from '../index';
import { redis } from '../index';

// Public API - No authentication required
export async function publicRoutes(fastify: FastifyInstance) {
  
  // Get system status
  fastify.get('/status', async () => {
    const nodes = await prisma.node.findMany({
      select: {
        id: true,
        name: true,
        isOnline: true,
        memory: true,
        memoryUsed: true,
        disk: true,
        diskUsed: true,
        cpu: true,
        cpuUsed: true,
      }
    });

    const totalServers = await prisma.server.count();
    const onlineServers = await prisma.server.count({
      where: { status: 'RUNNING' }
    });

    const totalUsers = await prisma.user.count();

    return {
      status: 'operational',
      timestamp: new Date().toISOString(),
      nodes: nodes.map(node => ({
        ...node,
        memoryPercent: node.memory > 0 ? Math.round((node.memoryUsed / node.memory) * 100) : 0,
        diskPercent: node.disk > 0 ? Math.round((node.diskUsed / node.disk) * 100) : 0,
      })),
      stats: {
        totalNodes: nodes.length,
        onlineNodes: nodes.filter(n => n.isOnline).length,
        totalServers,
        onlineServers,
        totalUsers,
      }
    };
  });

  // Get public servers
  fastify.get('/servers', async (request: FastifyRequest & { query: { page?: string, limit?: string } }) => {
    const page = parseInt(request.query.page || '1');
    const limit = Math.min(parseInt(request.query.limit || '20'), 100);
    const skip = (page - 1) * limit;

    const servers = await prisma.server.findMany({
      where: { isPublic: true },
      select: {
        id: true,
        name: true,
        description: true,
        version: true,
        type: true,
        status: true,
        domain: true,
        port: true,
        user: {
          select: {
            username: true,
          }
        }
      },
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
    });

    const total = await prisma.server.count({ where: { isPublic: true } });

    return {
      servers: servers.map(s => ({
        ...s,
        address: s.domain || `play.example.com:${s.port}`,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      }
    };
  });

  // Get specific public server
  fastify.get('/servers/:id', async (request: FastifyRequest & { params: { id: string } }, reply) => {
    const { id } = request.params;

    const server = await prisma.server.findFirst({
      where: { 
        id,
        isPublic: true 
      },
      select: {
        id: true,
        name: true,
        description: true,
        version: true,
        type: true,
        status: true,
        domain: true,
        port: true,
        createdAt: true,
        user: {
          select: {
            username: true,
          }
        }
      },
    });

    if (!server) {
      return reply.status(404).send({ error: 'Server not found' });
    }

    // Get cached stats if available
    const statsKey = `server:stats:${id}`;
    const cachedStats = await redis.get(statsKey);
    const stats = cachedStats ? JSON.parse(cachedStats) : {
      players: 0,
      maxPlayers: 20,
      tps: 20,
    };

    return {
      server: {
        ...server,
        address: server.domain || `play.example.com:${server.port}`,
        stats,
      }
    };
  });

  // Check maintenance mode
  fastify.get('/maintenance', async () => {
    const maintenance = await prisma.setting.findUnique({
      where: { key: 'maintenance_mode' },
    });

    const maintenanceMessage = await prisma.setting.findUnique({
      where: { key: 'maintenance_message' },
    });

    return {
      enabled: maintenance?.value === 'true',
      message: maintenanceMessage?.value || 'System is under maintenance',
      timestamp: new Date().toISOString(),
    };
  });
}

// External API with API key authentication
export async function externalRoutes(fastify: FastifyInstance) {
  
  // Middleware to validate API key
  fastify.addHook('onRequest', async (request: FastifyRequest & { user: any }, reply) => {
    const apiKey = request.headers['x-api-key'];
    
    if (!apiKey) {
      return reply.status(401).send({ error: 'API key required' });
    }

    const user = await prisma.user.findUnique({
      where: { apiKey: apiKey as string },
      select: {
        id: true,
        username: true,
        email: true,
        role: true,
      }
    });

    if (!user) {
      return reply.status(401).send({ error: 'Invalid API key' });
    }

    request.user = user;
  });

  // Get user's servers
  fastify.get('/servers', async (request: FastifyRequest & { user: any }) => {
    const servers = await prisma.server.findMany({
      where: { userId: request.user.userId },
      select: {
        id: true,
        name: true,
        status: true,
        version: true,
        type: true,
        port: true,
        domain: true,
        memory: true,
        cpu: true,
        disk: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return { servers };
  });

  // Control server via API
  fastify.post('/servers/:id/control', async (request: FastifyRequest & { user: any, params: { id: string }, body: { action: string } }, reply) => {
    const { id } = request.params;
    const { action } = request.body;

    if (!['start', 'stop', 'restart', 'kill'].includes(action)) {
      return reply.status(400).send({ error: 'Invalid action' });
    }

    const server = await prisma.server.findFirst({
      where: { 
        id,
        userId: request.user.userId 
      },
    });

    if (!server) {
      return reply.status(404).send({ error: 'Server not found' });
    }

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

    return { 
      success: true, 
      serverId: id,
      action,
      status: newStatus,
      timestamp: new Date().toISOString(),
    };
  });

  // Send command to server
  fastify.post('/servers/:id/command', async (request: FastifyRequest & { user: any, params: { id: string }, body: { command: string } }, reply) => {
    const { id } = request.params;
    const { command } = request.body;

    const server = await prisma.server.findFirst({
      where: { 
        id,
        userId: request.user.userId 
      },
    });

    if (!server) {
      return reply.status(404).send({ error: 'Server not found' });
    }

    if (server.status !== 'RUNNING') {
      return reply.status(400).send({ error: 'Server is not running' });
    }

    return { 
      success: true,
      serverId: id,
      command,
      timestamp: new Date().toISOString(),
    };
  });

  // Get server stats
  fastify.get('/servers/:id/stats', async (request: FastifyRequest & { user: any, params: { id: string } }, reply) => {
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

    // Get cached stats
    const statsKey = `server:stats:${id}`;
    const cachedStats = await redis.get(statsKey);
    
    return {
      serverId: id,
      stats: cachedStats ? JSON.parse(cachedStats) : {
        cpu: 0,
        memory: 0,
        memoryLimit: server.memory,
        disk: 0,
        diskLimit: server.disk,
        players: 0,
        maxPlayers: 20,
        tps: 20,
      },
      timestamp: new Date().toISOString(),
    };
  });

  // List backups
  fastify.get('/servers/:id/backups', async (request: FastifyRequest & { user: any, params: { id: string } }, reply) => {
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

    const backups = await prisma.backup.findMany({
      where: { serverId: id },
      orderBy: { createdAt: 'desc' },
    });

    return { backups };
  });

  // Get user info
  fastify.get('/user', async (request: FastifyRequest & { user: any }) => {
    return { user: request.user };
  });

  // Regenerate API key
  fastify.post('/user/apikey/regenerate', async (request: FastifyRequest & { user: any }) => {
    const newApiKey = crypto.randomUUID();

    await prisma.user.update({
      where: { id: request.user.id },
      data: { apiKey: newApiKey },
    });

    return { apiKey: newApiKey };
  });
}

import crypto from 'crypto';
