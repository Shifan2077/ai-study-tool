import fastify from 'fastify';
import { ENV } from './config/env-config.js';
import prismaPlugin from './plugins/prismaPlugin.js';
import authPlugin from './plugins/authPlugin.js';
import userRoutes from './routes/userRoutes.js';
import authRoutes from './routes/authRoutes.js';
import quizRoutes from './routes/quizRoutes.js';
import flashcardRoutes from './routes/flashcardRoutes.js';
import diagramFromDocRoutes from './routes/diagramRoutes.js';
import documentRoutes from './routes/documentRoutes.js';
import podcastRoutes from './routes/podcastRoutes.js';
import voiceRoutes from './routes/voiceRoutes.js';
import { logger } from './utils/logger.js';
import globalErrorHandlerPlugin from './plugins/globalErrorHandlerPlugin.js';
import diagramRoutes from './routes/diagramRoutes.js';
import fastifyStatic from '@fastify/static';
import path from 'path';

const server = fastify({
  loggerInstance: logger
});

await server.register(import('@fastify/cors'), {
  origin: ['http://localhost:4200'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
});

await server.register(import('@fastify/multipart'), {
  limits: {
    fileSize: 10 * 1024 * 1024
  }
});

await server.register(import('@fastify/rate-limit'), {
  max: 50,
  timeWindow: '1 minute',
  cache: 1000,
  allowList: [],
  continueExceeding: true,
  skipOnError: true
});

server.register(globalErrorHandlerPlugin);
server.register(prismaPlugin);
server.register(authPlugin);
server.register(fastifyStatic, {
  root: path.join(process.cwd(), 'public'),
  prefix: '/', // exposes /audio/*
});
server.register(authRoutes, { prefix: '/api/v1' });
server.register(diagramRoutes, { prefix: '/api/v1' });
server.register(userRoutes, { prefix: '/api/v1/users' });
server.register(documentRoutes, { prefix: '/api/v1/users' });
server.register(quizRoutes, { prefix: '/api/v1/users' });
server.register(flashcardRoutes, { prefix: '/api/v1/users' });
server.register(diagramFromDocRoutes, { prefix: '/api/v1/users' });
server.register(podcastRoutes, { prefix: '/api/v1/users' });
server.register(voiceRoutes, { prefix: '/api/v1/users' });

try {
  await server.listen({ port: ENV.PORT || 8000 });
} catch (err) {
  server.log.fatal(err);
  process.exit(1);
}
