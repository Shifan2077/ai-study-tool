import type { FastifyInstance } from 'fastify';
import { FlashcardController } from '../controllers/flashcardController.js';

// Schema for validation
const generateFlashcardsSchema = {
  body: {
    type: 'object',
    properties: {
      documentId: { type: 'string' },
      count: { type: 'number', minimum: 1, maximum: 20, default: 10 },
      difficulty: { type: 'string', enum: ['Easy', 'Medium', 'Hard'] }
    },
    required: ['documentId']
  }
};

function flashcardRoutes(server: FastifyInstance) {
  // Initialize controller
  const flashcardController = new FlashcardController();

  /**
   * Generate flashcards from a document
   * POST /api/v1/users/generateFlashcards
   * Requires authentication and user must have documents
   */
  server.post(
    '/generateFlashcards',
    {
      schema: generateFlashcardsSchema,
      preHandler: [
        server.requireAuth(),
        server.loadUserFromDb(),
        async (request, reply) => {
          await flashcardController.validateUserHasDocuments(request, reply);
        }
      ]
    },
    async (request, reply) => {
      await flashcardController.generateFlashcards(request, reply);
    }
  );

  server.get(
    '/flashcards',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      await flashcardController.listUserFlashcardDecks(request, reply);
    }
  );

  server.get(
    '/flashcards/:deckId',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      await flashcardController.getFlashcardDeckById(request, reply);
    }
  );

  server.post(
    '/flashcards/:deckId/share',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      await flashcardController.shareFlashcardDeck(request, reply);
    }
  );

  server.get(
    '/flashcards/shared/with-me',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      await flashcardController.getSharedWithMeFlashcardDecks(request, reply);
    }
  );
}

export default flashcardRoutes;
