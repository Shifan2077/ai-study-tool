import type { FastifyInstance } from 'fastify';
import { QuizController } from '../controllers/quizController.js';

// Schema for validation
const generateQuizSchema = {
  body: {
    type: 'object',
    properties: {
      documentId: { type: 'string' },
      count: { type: 'number', minimum: 1, maximum: 20, default: 5 },
      difficulty: { type: 'string', enum: ['Foundation', 'Core', 'Challenge'] }
    },
    required: ['documentId']
  }
};

function quizRoutes(server: FastifyInstance) {
  // Initialize controller
  const quizController = new QuizController();

  // generate quiz questions from a document
  server.post(
    '/generateQuiz',
    {
      schema: generateQuizSchema,
      preHandler: [
        server.requireAuth(),
        server.loadUserFromDb(),
        async (request, reply) => {
          await quizController.validateUserHasDocuments(request, reply);
        }
      ]
    },
    async (request, reply) => {
      await quizController.generateQuiz(request, reply);
    }
  );

  server.get(
    '/quizzes',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      await quizController.listUserQuizzes(request, reply);
    }
  );

  server.get(
    '/quizzes/teacher/progress',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      await quizController.getTeacherQuizProgress(request, reply);
    }
  );

  server.get(
    '/quizzes/shared/with-me',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      await quizController.getSharedWithMeQuizzes(request, reply);
    }
  );

  server.get(
    '/quizzes/:quizId',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      await quizController.getQuizById(request, reply);
    }
  );

  server.post(
    '/quizzes/:quizId/share',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      await quizController.shareQuiz(request, reply);
    }
  );

  server.post(
    '/quizzes/:quizId/complete',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      await quizController.completeSharedQuiz(request, reply);
    }
  );
}

export default quizRoutes;
