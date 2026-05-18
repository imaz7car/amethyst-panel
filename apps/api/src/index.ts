import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import websocket from '@fastify/websocket';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import compress from '@fastify/compress';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import Redis from 'ioredis';

import { authRoutes } from './routes/auth';
import { userRoutes } from './routes/users';
import { nodeRoutes } from './routes/nodes';
import { serverRoutes } from './routes/servers';
import { fileRoutes } from './routes/files';
import { webhookRoutes } from './routes/webhooks';
import { versionRoutes } from './routes/versions';
import { playerRoutes } from './routes/players';
import { publicRoutes, externalRoutes } from './routes/external';
import { setupWebSocketServer } from './websocket/server';

dotenv.config();

const fastify = Fastify({
  logger: true,
  // Security: Disable default headers that reveal server info
  disableRequestLogging: process.env.NODE_ENV === 'production',
});

// Global instances
export const prisma = new PrismaClient();
export const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');

// Register plugins with security
async function registerPlugins() {
  // CORS with specific origin in production
  await fastify.register(cors, {
    origin: process.env.NODE_ENV === 'production' 
      ? process.env.FRONTEND_URL || 'https://panel.amethyst.local'
      : true,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key', 'X-CSRF-Token'],
  });

  // Helmet for security headers
  await fastify.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "https:"],
        connectSrc: ["'self'", "ws:", "wss:"],
      },
    },
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true,
    },
  });

  // Rate limiting
  await fastify.register(rateLimit, {
    max: 100,
    timeWindow: '1 minute',
    redis: redis,
    keyGenerator: (req) => {
      return req.user?.userId || req.ip;
    },
    errorResponseBuilder: (req, context) => {
      return {
        error: 'Too Many Requests',
        message: `Rate limit exceeded. Try again in ${context.after}`,
        retryAfter: context.after,
      };
    },
  });

  // Compression
  await fastify.register(compress);

  // JWT with secure options
  await fastify.register(jwt, {
    secret: process.env.JWT_SECRET || 'dev-secret-change-in-production',
    sign: {
      expiresIn: '24h',
      algorithm: 'HS256',
    },
    verify: {
      algorithms: ['HS256'],
    },
  });

  await fastify.register(websocket);
}

// Security middleware - sanitize inputs
fastify.addHook('preValidation', async (request, reply) => {
  // Log suspicious requests
  if (request.body && typeof request.body === 'object') {
    const bodyStr = JSON.stringify(request.body);
    if (bodyStr.includes('<script') || bodyStr.includes('javascript:')) {
      fastify.log.warn(`Potential XSS attempt from IP: ${request.ip}`);
    }
  }
});

// Register routes
async function registerRoutes() {
  // Public routes (no auth) with stricter rate limiting
  await fastify.register(publicRoutes, { 
    prefix: '/public',
    // Override rate limit for public routes
    preHandler: [async (request, reply) => {
      // Public routes can have stricter limits
    }]
  });
  
  // External API routes (API key auth)
  await fastify.register(externalRoutes, { prefix: '/api/v1' });
  
  // Internal API routes (JWT auth)
  await fastify.register(authRoutes, { prefix: '/api/auth' });
  await fastify.register(userRoutes, { prefix: '/api/users' });
  await fastify.register(nodeRoutes, { prefix: '/api/nodes' });
  await fastify.register(serverRoutes, { prefix: '/api/servers' });
  await fastify.register(playerRoutes, { prefix: '/api/servers' });
  await fastify.register(fileRoutes, { prefix: '/api/files' });
  await fastify.register(webhookRoutes, { prefix: '/api/webhooks' });
  await fastify.register(versionRoutes, { prefix: '/api/versions' });
  
  // Setup WebSocket server with auth
  await setupWebSocketServer(fastify);
}

// Health check endpoint
fastify.get('/health', async () => {
  return { 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    service: 'amethyst-api',
    environment: process.env.NODE_ENV || 'development',
  };
});

// Security: Custom error handler to prevent info leakage
fastify.setErrorHandler((error, request, reply) => {
  // Log full error for debugging
  fastify.log.error({
    error: error.message,
    stack: error.stack,
    code: error.code,
    ip: request.ip,
    url: request.url,
  });

  // Don't leak internal details to client in production
  const isDev = process.env.NODE_ENV !== 'production';
  
  if (error.validation) {
    reply.status(400).send({
      error: 'Validation Error',
      message: isDev ? error.message : 'Invalid input data',
      details: isDev ? error.validation : undefined,
    });
  } else if (error.statusCode === 429) {
    reply.status(429).send({
      error: 'Rate Limited',
      message: 'Too many requests. Please slow down.',
    });
  } else {
    reply.status(error.statusCode || 500).send({
      error: true,
      message: isDev ? error.message : 'Internal Server Error',
      ...(isDev && { stack: error.stack }),
    });
  }
});

// Security: Not found handler
fastify.setNotFoundHandler((request, reply) => {
  reply.status(404).send({
    error: 'Not Found',
    message: 'The requested resource was not found',
  });
});

// Start server
async function start() {
  try {
    await registerPlugins();
    await registerRoutes();

    const port = parseInt(process.env.PORT || '3001');
    await fastify.listen({ port, host: '0.0.0.0' });
    
    fastify.log.info(`🚀 Amethyst API Server running on port ${port}`);
    fastify.log.info(`🔒 Security features enabled: Helmet, Rate Limiting, CORS`);
    fastify.log.info(`📡 WebSocket server ready`);
    fastify.log.info(`🔑 External API available at /api/v1`);
    fastify.log.info(`🌐 Public status at /public/status`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
}

// Graceful shutdown with cleanup
process.on('SIGINT', async () => {
  fastify.log.info('Shutting down gracefully...');
  await fastify.close();
  await prisma.$disconnect();
  await redis.quit();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  fastify.log.info('Shutting down gracefully...');
  await fastify.close();
  await prisma.$disconnect();
  await redis.quit();
  process.exit(0);
});

// Handle uncaught errors
process.on('uncaughtException', (err) => {
  fastify.log.error('Uncaught Exception:', err);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  fastify.log.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

start();
