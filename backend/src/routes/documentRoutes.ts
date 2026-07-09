import type { FastifyInstance } from 'fastify';
import { DocumentController } from '../controllers/documentController.js';

function documentRoutes(server: FastifyInstance) {
  const controller = new DocumentController();

  // Upload document
  server.post(
    '/documents/upload',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      return controller.uploadDocument(request, reply);
    }
  );

  // List user's documents (paginated)
  server.get(
    '/documents',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      return controller.listUserDocuments(request, reply);
    }
  );

  // Delete a document
  server.delete(
    '/documents/:documentId',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      return controller.deleteDocument(request, reply);
    }
  );
}

export default documentRoutes;
