import fp from 'fastify-plugin';
import { ENV } from '../config/env-config.js';
import { PrismaClient } from '@prisma/client';

declare module 'fastify' {
  interface FastifyInstance {
    prisma: PrismaClient;
  }
}

export default fp(async (fastify) => {
  const prisma = new PrismaClient({
    log:
      ENV.NODE_ENV === 'development'
        ? ['query', 'info', 'warn', 'error']
        : ['warn', 'error']
  });
  try {
    await prisma.$connect();
    fastify.log.info('Prisma connected to database');
  } catch (err) {
    fastify.log.error({ err }, 'Failed to connect to database');
    throw err;
  }

  fastify.decorate('prisma', prisma);

  fastify.addHook('onClose', async () => {
    await prisma.$disconnect();
    fastify.log.info('Prisma disconnected');
  });
});
