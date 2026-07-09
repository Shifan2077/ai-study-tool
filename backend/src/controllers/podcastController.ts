 
 
 
import type { FastifyRequest, FastifyReply } from 'fastify';
import { PodcastService } from '../services/podcastService.js';
import { CreatePodcastRequestSchema, type CreatePodcastRequest } from '../schemas/podcast.js';
import { ZodError } from 'zod';
import { DEFAULT_MURF_VOICE_ID, isAllowedMurfVoice } from '../constants/murf-voices.js';

interface GetPodcastParams {
  podcastId: string;
}

interface ListPodcastsQuery {
  page?: string;
  limit?: string;
}

export class PodcastController {
  async createPodcast(request: FastifyRequest, reply: FastifyReply) {
    try {
      const body = request.body as CreatePodcastRequest;
      const validatedInput = CreatePodcastRequestSchema.parse(body);

      const userId = request.dbUser.userId;

      // Verify document exists and belongs to user
      const document = await request.server.prisma.document.findUnique({
        where: { documentId: validatedInput.documentId }
      });

      if (!document) {
        return reply.code(404).send({
          success: false,
          message: 'Document not found'
        });
      }

      if (document.userId !== userId) {
        return reply.code(403).send({
          success: false,
          message: 'Access denied: This document does not belong to you'
        });
      }

      const podcastService = new PodcastService();
      const resolvedVoiceId = validatedInput.voiceId?.trim() || DEFAULT_MURF_VOICE_ID;

      if (!isAllowedMurfVoice(resolvedVoiceId)) {
        return reply.code(400).send({
          success: false,
          message: 'Invalid voiceId'
        });
      }

      // Create podcast and queue generation
      const podcastId = await podcastService.createPodcast(
        request.server.prisma,
        userId,
        validatedInput.documentId,
        validatedInput.prompt,
        resolvedVoiceId
      );

      request.log.info(`Podcast creation initiated: ${podcastId} for "${validatedInput.prompt}"`);

      return reply.code(202).send({
        success: true,
        message: 'Podcast generation started',
        data: {
          podcastId,
          status: 'PENDING',
          documentId: validatedInput.documentId,
          voiceId: resolvedVoiceId
        }
      });
    } catch (error) {
      if (error instanceof ZodError) {
        return reply.code(400).send({
          success: false,
          message: 'Invalid request data',
          errors: error.errors
        });
      }

      request.log.error({ error }, 'Error creating podcast');
      return reply.code(500).send({
        success: false,
        message: `Failed to create podcast: ${(error as Error).message}`
      });
    }
  }

  async getPodcastStatus(request: FastifyRequest, reply: FastifyReply) {
    try {
      const params = request.params as GetPodcastParams;
      const userId = request.dbUser.userId;

      // Verify ownership first
      const podcastRecord = await request.server.prisma.podcast.findUnique({
        where: { podcastId: params.podcastId },
        select: { userId: true }
      });

      if (!podcastRecord) {
        return reply.code(404).send({
          success: false,
          message: 'Podcast not found'
        });
      }

      if (podcastRecord.userId !== userId) {
        return reply.code(403).send({
          success: false,
          message: 'Access denied: This podcast does not belong to you'
        });
      }

      const podcastService = new PodcastService();
      const podcast = await podcastService.getPodcastStatus(request.server.prisma, params.podcastId);

      return reply.send({
        success: true,
        data: {
          podcastId: podcast.podcastId,
          status: podcast.status,
          audioUrl: podcast.audioUrl,
          duration: podcast.duration,
          createdAt: podcast.createdAt.toISOString(),
          voiceId: podcast.voiceId ?? null
        }
      });
    } catch (error) {
      request.log.error({ error }, 'Error retrieving podcast status');
      return reply.code(500).send({
        success: false,
        message: 'Failed to retrieve podcast status'
      });
    }
  }

  async getUserPodcasts(request: FastifyRequest, reply: FastifyReply) {
    try {
      const userId = request.dbUser.userId;
      const query = request.query as ListPodcastsQuery;

      const page = Math.max(1, parseInt(query.page || '1'));
      const limit = Math.min(50, Math.max(1, parseInt(query.limit || '10')));

      const podcastService = new PodcastService();
      const result = await podcastService.getUserPodcasts(request.server.prisma, userId, limit, page);

      return reply.send({
        success: true,
        data: {
          podcasts: result.podcasts.map((podcast) => ({
            podcastId: podcast.podcastId,
            documentId: podcast.documentId,
            documentName: podcast.documentName,
            status: podcast.status,
            audioUrl: podcast.audioUrl,
            duration: podcast.duration,
            createdAt: podcast.createdAt.toISOString(),
            voiceId: podcast.voiceId ?? null
          })),
          hasMore: result.hasMore,
          page: result.page,
          limit: result.limit
        }
      });
    } catch (error: unknown) {
      request.log.error({ error }, 'Error listing user podcasts');
      return reply.code(500).send({
        success: false,
        message: 'Failed to list podcasts'
      });
    }
  }
}
