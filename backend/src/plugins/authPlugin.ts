import fp from 'fastify-plugin';
import Auth0 from '@auth0/auth0-fastify-api';
import { ENV } from '../config/env-config.js';
import type { FastifyReply, FastifyRequest, preHandlerHookHandler } from 'fastify';
import { type Auth0UserInfo, UserRoleSchema } from '../schemas/auth.js';
import type { User } from '@prisma/client';

declare module 'fastify' {
  interface FastifyInstance {
    fetchUserInfo: (request: FastifyRequest) => Promise<Auth0UserInfo | null>;
    ensureUserInDb: (opts?: { requireEmail?: boolean; allowRoleSelection?: boolean }) => preHandlerHookHandler;
    loadUserFromDb: () => preHandlerHookHandler;
  }

  interface FastifyRequest {
    dbUser: User;
  }
}

export default fp(async (fastify) => {
  await fastify.register(Auth0, {
    domain: ENV.AUTH0_DOMAIN,
    audience: ENV.AUTH0_AUDIENCE
  });

  fastify.decorate('fetchUserInfo', async (request: FastifyRequest): Promise<Auth0UserInfo | null> => {
    const auth = request.headers.authorization;
    if (!auth) return null;

    try {
      const userData = await fetch(`https://${ENV.AUTH0_DOMAIN}/userinfo`, {
        headers: { Authorization: auth }
      });

      if (!userData.ok) {
        fastify.log.warn({ status: userData.status, statusText: userData.statusText }, 'userinfo failed');
      }

      return (await userData.json()) as Auth0UserInfo;
    } catch (err) {
      fastify.log.error({ err }, 'userinfo failed');
      return null;
    }
  });

  fastify.decorate('ensureUserInDb', (opts?: { requireEmail?: boolean; allowRoleSelection?: boolean }) => {
    const requireEmail = opts?.requireEmail ?? false;
    const allowRoleSelection = opts?.allowRoleSelection ?? false;

    return async (request, reply) => {
      const sub = request.user?.sub;
      if (!sub) return reply.code(401).send({ success: false, message: 'Unauthorized' });

      const profile = await fastify.fetchUserInfo(request);
      if (!profile) return reply.code(502).send({ success: false, message: 'Failed to fetch profile' });

      const { email, name, nickName, picture } = profile;
      let displayName = nickName ?? name;

      if (displayName === email) {
        displayName = email.split('@')[0];
      }

      if (requireEmail && !email) {
        return reply.code(422).send({ success: false, message: 'Email is required' });
      }

      const provider: string = sub.split('|')[0] ?? 'auth0';
      const userId = sub.includes('|') ? (sub.split('|')[1] ?? sub) : sub;
      const requestRole = (request.query as { role?: string } | undefined)?.role;
      const parsedRole = requestRole ? UserRoleSchema.safeParse(requestRole.toUpperCase()) : null;
      const requestedRole = allowRoleSelection && parsedRole?.success ? parsedRole.data : undefined;

      const updateData: { email?: string; userName?: string; picture?: string } = {};
      if (email) updateData.email = email;
      if (displayName) updateData.userName = displayName;
      if (picture) updateData.picture = picture;

      try {
        const existingUser = await fastify.prisma.user.findUnique({
          where: { userId }
        });

        const dbUser = existingUser
          ? await fastify.prisma.user.update({
              where: { userId },
              data: updateData
            })
          : await fastify.prisma.user.create({
              data: {
                userId,
                email,
                provider,
                role: requestedRole ?? 'STUDENT',
                ...(displayName ? { userName: displayName } : {}),
                ...(picture ? { picture } : {})
              }
            });

        request.dbUser = dbUser;
      } catch (err) {
        fastify.log.error({ err }, 'upsert user error');
        return reply.code(500).send({ success: false, messsage: 'Failed to persist user' });
      }
    };
  });

  fastify.decorate('loadUserFromDb', () => {
    return async (request: FastifyRequest, reply: FastifyReply) => {
      const sub = request.user.sub;
      if (!sub) return reply.code(401).send({ success: false, message: 'Unauthorized' });

      const userId = sub.includes('|') ? sub.split('|')[1] : sub;
      if (!userId) {
        return reply.code(400).send({ success: false, message: 'Invalid user ID format' });
      }

      try {
        const user = await fastify.prisma.user.findUnique({
          where: { userId }
        });

        if (!user) {
          return reply.code(404).send({ success: false, message: 'User not found in database' });
        }

        request.dbUser = user;
      } catch (error) {
        fastify.log.error({ error }, 'Failed to load user from database');
        return reply.code(500).send({ success: false, message: 'Failed to load user from database' });
      }
    };
  });
});
