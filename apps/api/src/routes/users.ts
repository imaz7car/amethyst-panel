import { FastifyInstance, FastifyRequest } from 'fastify';
import { prisma } from '../index';
import { authenticate } from './auth';

export async function userRoutes(fastify: FastifyInstance) {
  fastify.addHook('onRequest', authenticate);

  // Get all users (admin only)
  fastify.get('/', async (request: FastifyRequest & { user: any }, reply) => {
    if (request.user.role !== 'ADMIN') {
      return reply.status(403).send({ error: 'Forbidden' });
    }

    const users = await prisma.user.findMany({
      select: {
        id: true,
        username: true,
        email: true,
        role: true,
        createdAt: true,
        _count: {
          select: { servers: true }
        }
      },
    });

    return { users };
  });

  // Get user by ID
  fastify.get('/:id', async (request: FastifyRequest & { user: any, params: { id: string } }, reply) => {
    const { id } = request.params;
    
    // Users can only view their own profile unless they're admin
    if (request.user.userId !== id && request.user.role !== 'ADMIN') {
      return reply.status(403).send({ error: 'Forbidden' });
    }

    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        username: true,
        email: true,
        role: true,
        createdAt: true,
        servers: {
          select: {
            id: true,
            name: true,
            status: true,
            version: true,
            type: true,
          }
        }
      },
    });

    if (!user) {
      return reply.status(404).send({ error: 'User not found' });
    }

    return { user };
  });
}
