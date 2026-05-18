import { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../index';
import { authenticate } from './auth';

const createNodeSchema = z.object({
  name: z.string().min(1),
  fqdn: z.string(),
  port: z.number().default(8080),
  memory: z.number().default(0),
  disk: z.number().default(0),
  cpu: z.number().default(0),
});

export async function nodeRoutes(fastify: FastifyInstance) {
  fastify.addHook('onRequest', authenticate);

  // Get all nodes
  fastify.get('/', async () => {
    const nodes = await prisma.node.findMany({
      include: {
        _count: {
          select: { servers: true }
        }
      }
    });
    return { nodes };
  });

  // Create node
  fastify.post('/', async (request: FastifyRequest & { user: any }, reply) => {
    if (request.user.role !== 'ADMIN') {
      return reply.status(403).send({ error: 'Forbidden' });
    }

    try {
      const body = createNodeSchema.parse(request.body);
      
      const node = await prisma.node.create({
        data: {
          ...body,
          token: uuidv4(),
        },
      });

      return { node };
    } catch (error) {
      if (error instanceof z.ZodError) {
        return reply.status(400).send({ error: error.errors });
      }
      throw error;
    }
  });

  // Get node by ID
  fastify.get('/:id', async (request: FastifyRequest & { params: { id: string } }, reply) => {
    const { id } = request.params;
    
    const node = await prisma.node.findUnique({
      where: { id },
      include: {
        servers: {
          select: {
            id: true,
            name: true,
            status: true,
            memory: true,
            cpu: true,
          }
        }
      }
    });

    if (!node) {
      return reply.status(404).send({ error: 'Node not found' });
    }

    return { node };
  });

  // Delete node
  fastify.delete('/:id', async (request: FastifyRequest & { user: any, params: { id: string } }, reply) => {
    if (request.user.role !== 'ADMIN') {
      return reply.status(403).send({ error: 'Forbidden' });
    }

    const { id } = request.params;
    
    await prisma.node.delete({
      where: { id },
    });

    return { success: true };
  });
}
