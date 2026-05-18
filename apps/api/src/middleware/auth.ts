import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';

export async function authenticate(request: FastifyRequest & { user: any }, reply: FastifyReply) {
  try {
    await request.jwtVerify();
  } catch (err) {
    reply.status(401).send({ error: 'Unauthorized' });
  }
}

// Extend Fastify types
declare module 'fastify' {
  interface FastifyRequest {
    user: {
      userId: string;
      email: string;
      role: string;
    };
  }
}
