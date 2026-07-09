import fastify from 'fastify';
import { ENV } from './config/env-config.js';
import prisma from './plugins/prismaPlugin.js';

const server = fastify({
  logger: true
});

server.register(prisma);

server.get('/', async (_request, _response) => {
  return 'hello world';
});
const port = ENV.PORT || 8080;

server.listen({ port }, (err, address) => {
  if (err) {
    console.error(err);
    process.exit(1);
  }
  console.log(`Server listening at ${address}`);
});
