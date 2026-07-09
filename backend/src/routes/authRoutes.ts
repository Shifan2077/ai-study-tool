import { type FastifyInstance } from 'fastify';

function userRoutes(server: FastifyInstance) {
  server.get('/checkAuth', { preHandler: [server.requireAuth()] }, async (request, reply) => {
    request.log.info('The /checkAuth route is called');
    return reply.send({ claims: request.user }); // req.user contains token claims (iss, sub, aud, scope/permissions, etc.)
  });

  server.get(
    '/addUser',
    {
      preHandler: [server.requireAuth(), server.ensureUserInDb({ requireEmail: false, allowRoleSelection: true })]
    },
    async (req, reply) => {
      return reply.send({ success: true, message: 'User addded to database', user: req.dbUser ?? null });
    }
  );

  server.get(
    '/me',
    {
      preHandler: [server.requireAuth(), server.loadUserFromDb()]
    },
    async (req, reply) => {
      return reply.send({ success: true, user: req.dbUser ?? null });
    }
  );
}

export default userRoutes;
