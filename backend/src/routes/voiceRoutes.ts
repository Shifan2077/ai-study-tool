import type { FastifyInstance } from 'fastify';
import { VoiceController } from '../controllers/voiceController.js';

function voiceRoutes(server: FastifyInstance) {
  const controller = new VoiceController();

  server.post(
    '/tts/preview',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      return controller.preview(request, reply);
    }
  );
}

export default voiceRoutes;
