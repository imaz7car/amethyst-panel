import { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import crypto from 'crypto';
import { prisma } from '../index';
import { authenticate } from './auth';

const webhookSchema = z.object({
  name: z.string().min(1),
  url: z.string().url(),
  events: z.array(z.enum([
    'SERVER_CREATED',
    'SERVER_STARTED', 
    'SERVER_STOPPED',
    'SERVER_CRASHED',
    'BACKUP_CREATED',
    'BACKUP_FAILED',
    'MAINTENANCE_STARTED',
    'MAINTENANCE_ENDED',
    'USER_REGISTERED'
  ])),
});

export async function webhookRoutes(fastify: FastifyInstance) {
  fastify.addHook('onRequest', authenticate);

  // Get all webhooks
  fastify.get('/', async (request: FastifyRequest & { user: any }) => {
    const webhooks = await prisma.webhook.findMany({
      where: { userId: request.user.userId },
      orderBy: { createdAt: 'desc' },
    });

    return { webhooks };
  });

  // Create webhook
  fastify.post('/', async (request: FastifyRequest & { user: any }, reply) => {
    try {
      const body = webhookSchema.parse(request.body);
      
      const secret = crypto.randomBytes(32).toString('hex');
      
      const webhook = await prisma.webhook.create({
        data: {
          ...body,
          secret,
          userId: request.user.userId,
        },
      });

      return { webhook };
    } catch (error) {
      if (error instanceof z.ZodError) {
        return reply.status(400).send({ error: error.errors });
      }
      throw error;
    }
  });

  // Update webhook
  fastify.put('/:id', async (request: FastifyRequest & { user: any, params: { id: string } }, reply) => {
    try {
      const { id } = request.params;
      const body = webhookSchema.partial().parse(request.body);

      const webhook = await prisma.webhook.findFirst({
        where: { id, userId: request.user.userId },
      });

      if (!webhook) {
        return reply.status(404).send({ error: 'Webhook not found' });
      }

      const updated = await prisma.webhook.update({
        where: { id },
        data: body,
      });

      return { webhook: updated };
    } catch (error) {
      if (error instanceof z.ZodError) {
        return reply.status(400).send({ error: error.errors });
      }
      throw error;
    }
  });

  // Delete webhook
  fastify.delete('/:id', async (request: FastifyRequest & { user: any, params: { id: string } }, reply) => {
    const { id } = request.params;

    const webhook = await prisma.webhook.findFirst({
      where: { id, userId: request.user.userId },
    });

    if (!webhook) {
      return reply.status(404).send({ error: 'Webhook not found' });
    }

    await prisma.webhook.delete({
      where: { id },
    });

    return { success: true };
  });

  // Test webhook
  fastify.post('/:id/test', async (request: FastifyRequest & { user: any, params: { id: string } }, reply) => {
    const { id } = request.params;

    const webhook = await prisma.webhook.findFirst({
      where: { id, userId: request.user.userId },
    });

    if (!webhook) {
      return reply.status(404).send({ error: 'Webhook not found' });
    }

    // Send test payload
    const payload = {
      event: 'TEST',
      timestamp: new Date().toISOString(),
      data: { message: 'This is a test webhook' },
    };

    try {
      const signature = crypto
        .createHmac('sha256', webhook.secret)
        .update(JSON.stringify(payload))
        .digest('hex');

      const response = await fetch(webhook.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Webhook-Signature': `sha256=${signature}`,
          'X-Webhook-Event': 'TEST',
        },
        body: JSON.stringify(payload),
      });

      await prisma.webhook.update({
        where: { id },
        data: { lastTriggeredAt: new Date() },
      });

      return { 
        success: true, 
        status: response.status,
        statusText: response.statusText 
      };
    } catch (error) {
      return reply.status(500).send({ 
        error: 'Failed to send webhook',
        details: (error as Error).message 
      });
    }
  });
}

// Webhook service for triggering webhooks
export async function triggerWebhooks(
  event: string,
  data: any,
  userId?: string
) {
  const webhooks = await prisma.webhook.findMany({
    where: {
      isActive: true,
      events: { has: event },
      ...(userId && { userId }),
    },
  });

  const payload = {
    event,
    timestamp: new Date().toISOString(),
    data,
  };

  for (const webhook of webhooks) {
    try {
      const signature = crypto
        .createHmac('sha256', webhook.secret)
        .update(JSON.stringify(payload))
        .digest('hex');

      await fetch(webhook.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Webhook-Signature': `sha256=${signature}`,
          'X-Webhook-Event': event,
        },
        body: JSON.stringify(payload),
      });

      await prisma.webhook.update({
        where: { id: webhook.id },
        data: { lastTriggeredAt: new Date() },
      });
    } catch (error) {
      console.error(`Failed to trigger webhook ${webhook.id}:`, error);
    }
  }
}
