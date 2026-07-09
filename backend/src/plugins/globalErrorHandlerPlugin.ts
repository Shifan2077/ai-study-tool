import fp from 'fastify-plugin';
import { AppError } from '../utils/error.js';
import type { FastifyInstance } from 'fastify';

export default fp(function (fastify: FastifyInstance) {
  fastify.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      request.log.error({ error: error }, error.message);
      reply.code(error.statusCode).send({
        success: false,
        message: error.message
      });
      return;
    }
    request.log.error({ err: error }, 'Unhandled error');

    reply.code(500).send({
      success: false,
      message: 'Internal Server Error'
    });
  });
});
