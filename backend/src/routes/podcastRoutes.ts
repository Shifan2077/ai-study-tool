import type { FastifyInstance } from 'fastify';
import { PodcastController } from '../controllers/podcastController.js';

const createPodcastSchema = {
  body: {
    type: 'object',
    properties: {
      documentId: { type: 'string' },
      prompt: { type: 'string', minLength: 5, maxLength: 500 }
    },
    required: ['documentId', 'prompt']
  }
};

const getPodcastStatusSchema = {
  params: {
    type: 'object',
    properties: {
      podcastId: { type: 'string' }
    },
    required: ['podcastId']
  }
};

function podcastRoutes(server: FastifyInstance) {
  const podcastController = new PodcastController();

  // Create podcast (returns 202 Accepted)
  server.post(
    '/podcasts',
    {
      schema: createPodcastSchema,
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      await podcastController.createPodcast(request, reply);
    }
  );

  // Get podcast status
  server.get(
    '/podcasts/:podcastId/status',
    {
      schema: getPodcastStatusSchema,
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      await podcastController.getPodcastStatus(request, reply);
    }
  );

  // List user podcasts
  server.get(
    '/podcasts',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      await podcastController.getUserPodcasts(request, reply);
    }
  );
}

export default podcastRoutes;
