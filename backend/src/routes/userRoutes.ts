import type { FastifyInstance } from 'fastify';
import { DocumentController } from '../controllers/documentController.js';
import { ChatController } from '../controllers/chatController.js';
import { UserController } from '../controllers/userController.js';

// schema for validations
const askRAGSchema = {
  body: {
    type: 'object',
    properties: {
      userQuestion: { type: 'string' },
      documentId: { type: 'string' }
    },
    required: ['userQuestion', 'documentId']
  }
};

function userRoutes(server: FastifyInstance) {
  // Initialize controllers
  const documentController = new DocumentController();
  const chatController = new ChatController();
  const userController = new UserController();

  // health check
  server.get('/healthCheck', async (request, reply) => {
    request.log.info('health: ok');
    return reply.send({ status: 'ok' });
  });

  // document upload endpoint
  server.post(
    '/uploadDoc',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      await documentController.uploadDocument(request, reply);
    }
  );

  /*  
  if user does not upload any document
  or system fails to save the document properly
  or system fails to read the document

  send the user query (question) to this endpoint which will be answerd my LLM model directly.
  */
  server.post(
    '/askModel',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      await chatController.handleDirectChat(request, reply);
    }
  );

  // chat endpoint for RAG queries
  server.post(
    '/askRAG',
    {
      schema: askRAGSchema,
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      await chatController.handleRAGChat(request, reply);
    }
  );

  // search users by email or name
  server.get(
    '/search',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      await userController.searchUsers(request, reply);
    }
  );

  server.get(
    '/teacher/students',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      await userController.getTeacherStudents(request, reply);
    }
  );

  server.get(
    '/teacher/students/search',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      await userController.searchAvailableStudents(request, reply);
    }
  );

  server.post(
    '/teacher/students',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      await userController.addTeacherStudents(request, reply);
    }
  );

  server.delete(
    '/teacher/students/:studentId',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (request, reply) => {
      await userController.removeTeacherStudent(request, reply);
    }
  );
}

export default userRoutes;
