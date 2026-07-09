import type { FastifyInstance } from 'fastify';
import { DiagramController } from '../controllers/diagramController.js';

function diagramFromDocRoutes(server: FastifyInstance) {
  const controller = new DiagramController();

  server.post(
    '/diagram/create',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      return controller.createDiagram(request, reply);
    }
  );

  // generate diagram from document
  server.post(
    '/diagram/generate-from-document',
    {
      preHandler: [server.requireAuth(), server.ensureUserInDb()]
    },
    async (request, reply) => {
      return controller.generateFromDocument(request, reply);
    }
  );

  // List user's diagrams (paginated)
  server.get(
    '/diagrams',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      return controller.listUserDiagrams(request, reply);
    }
  );

  // Get a single diagram by ID
  server.get(
    '/diagrams/:diagramId',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      return controller.getDiagramById(request, reply);
    }
  );

  // Get diagram payload (mermaid + nodes + audio)
  server.get(
    '/diagrams/:diagramId/content',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      return controller.getDiagramContent(request, reply);
    }
  );
}

export default diagramFromDocRoutes;
