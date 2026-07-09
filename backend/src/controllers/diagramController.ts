import type { FastifyReply, FastifyRequest } from 'fastify';
import { generateDiagramFromGemini } from '../services/gemini.service.js';
import { TTSService } from '../services/tts.service.js';
import { HybridRetriever } from '../services/rag-model/vectordb/hybridRetriever.js';
import VectorDBService from '../services/rag-model/vectordb/vectorDBService.js';
import logger from '../utils/logger.js';
import { GenerateDiagramFromDocumentSchema } from '../schemas/diagram.js';
import { DiagramService } from '../services/diagramService.js';
import { DiagramStorageService } from '../services/diagram-storage.service.js';
import { PaginationQuerySchema } from '../schemas/common.js';
import { DEFAULT_MURF_VOICE_ID, isAllowedMurfVoice } from '../constants/murf-voices.js';

export class DiagramController {
  private diagramService: DiagramService;
  private vectorDBService: VectorDBService;
  private ttsService: TTSService;
  private diagramStorage: DiagramStorageService;
  private log = logger.child({ module: 'diagram-controller' });

  constructor() {
    this.diagramService = new DiagramService();
    this.vectorDBService = new VectorDBService();
    this.ttsService = new TTSService();
    this.diagramStorage = new DiagramStorageService();
  }

  async createDiagram(request: FastifyRequest, reply: FastifyReply) {
    const { query, documentId, voiceId } = request.body as {
      query: string;
      documentId: string;
      voiceId?: string;
    };

    const resolvedVoiceId = voiceId?.trim() || DEFAULT_MURF_VOICE_ID;

    if (!isAllowedMurfVoice(resolvedVoiceId)) {
      return reply.code(400).send({ error: 'Invalid voiceId' });
    }

    if (!query?.trim()) {
      return reply.code(400).send({ error: 'Query is required' });
    }

    if (!documentId?.trim()) {
      return reply.code(400).send({ error: 'DocumentId is required' });
    }

    // Get userId from database (matches how documents are stored)
    const userId = request.dbUser?.userId;
    if (!userId) {
      return reply.code(401).send({ error: 'User not authenticated' });
    }

    this.log.info(`Generating diagram for user ${userId}, doc: ${documentId}, query: ${query}`);

    // Retrieve relevant chunks from document
    const retriever = new HybridRetriever(this.vectorDBService.pinecone);
    const chunks = await retriever.retrieveChunks(query, userId, documentId, undefined, 10);

    if (chunks.length === 0) {
      return reply.code(404).send({
        error: 'No relevant content found in document for this query'
      });
    }

    this.log.info(`Retrieved ${chunks.length} chunks from document`);

    // Combine chunks as theory input
    const theory = chunks.map((c) => c.content).join('\n\n---\n\n');

    // Generate diagram from retrieved content
    const diagram = await generateDiagramFromGemini(theory);

    // Generate audio for each node
    const audioMap = await this.ttsService.generateTtsAudioWithVoice(diagram.nodes, resolvedVoiceId);
    const audioKeyMap = this.ttsService.buildAudioKeyMap(diagram.nodes, resolvedVoiceId);

    const savedDiagram = await request.server.prisma.diagram.create({
      data: {
        userId,
        documentId,
        mermaidCode: diagram.mermaid,
        summary: '',
        topic: query.trim()
      }
    });

    await this.diagramStorage.saveDiagram(userId, {
      diagramId: savedDiagram.diagramId,
      documentId,
      topic: query.trim(),
      voiceId: resolvedVoiceId,
      mermaid: diagram.mermaid,
      nodes: diagram.nodes,
      audioKeyMap,
      createdAt: savedDiagram.createdAt.toISOString()
    });

    return reply.send({
      diagramId: savedDiagram.diagramId,
      topic: query.trim(),
      voiceId: resolvedVoiceId,
      mermaid: diagram.mermaid,
      nodes: diagram.nodes,
      audioMap,
      chunksUsed: chunks.length
    });
  }

  async generateFromDocument(request: FastifyRequest, reply: FastifyReply) {
    try {
      // validate request body
      const validationResult = GenerateDiagramFromDocumentSchema.safeParse(request.body);
      if (!validationResult.success) {
        return reply.code(400).send({
          success: false,
          message: 'Invalid request data',
          errors: validationResult.error.errors.map((e) => ({
            field: e.path.join('.'),
            message: e.message
          }))
        });
      }
      const { documentId, prompt, topK } = validationResult.data;

      const userId = request.dbUser.userId;
      const result = await this.diagramService.generateMermaidDiagramFromDocument(
        userId,
        documentId,
        prompt,
        topK || 5,
        request.server.prisma
      );
      return reply.send({
        success: true,
        data: {
          diagramId: result.diagramId,
          mermaidCode: result.mermaidCode,
          summary: result.summary,
          createdAt: result.createdAt.toISOString()
        }
      });
    } catch (error) {
      request.log.error({ error }, 'Error generating diagram from document');
      const errorMessage = (error as Error).message;
      if (errorMessage.includes('Document not found')) {
        return reply.code(404).send({
          success: false,
          message: 'Document not found or you do not have access to it'
        });
      }
      if (errorMessage.includes('No relevant content found')) {
        return reply.code(400).send({
          success: false,
          message: 'Could not find relevant content in the document for your query. Try rephrasing your request.'
        });
      }
      if (errorMessage.includes('Mermaid')) {
        return reply.code(500).send({
          success: false,
          message: 'Failed to generate valid diagram. Please try again with a different prompt.'
        });
      }
      return reply.code(500).send({
        success: false,
        message: 'Failed to generate diagram. Please try again.'
      });
    }
  }

  /**
   * List user's diagrams with pagination
   * GET /api/v1/users/:userId/diagrams?page=1&limit=10
   */
  async listUserDiagrams(request: FastifyRequest, reply: FastifyReply) {
    try {
      const userId = request.dbUser.userId;

      // Validate query parameters
      const query = request.query as Record<string, unknown>;
      const validationResult = PaginationQuerySchema.safeParse({
        page: query.page ? parseInt(query.page as string) : undefined,
        limit: query.limit ? parseInt(query.limit as string) : undefined
      });

      if (!validationResult.success) {
        return reply.code(400).send({
          success: false,
          message: 'Invalid pagination parameters',
          errors: validationResult.error.errors.map((e) => ({
            field: e.path.join('.'),
            message: e.message
          }))
        });
      }

      const { page = 1, limit = 10 } = validationResult.data;

      const result = await this.diagramService.listUserDiagrams(userId, page, limit, request.server.prisma);

      return reply.send({
        success: true,
        data: {
          diagrams: result.diagrams,
          hasMore: result.hasMore
        }
      });
    } catch (error) {
      request.log.error({ error }, 'Error listing diagrams');
      return reply.code(500).send({
        success: false,
        message: 'Failed to list diagrams'
      });
    }
  }

  /**
   * Get a single diagram by ID
   * GET /api/v1/users/diagrams/:diagramId
   */
  async getDiagramById(request: FastifyRequest, reply: FastifyReply) {
    try {
      const userId = request.dbUser.userId;
      const params = request.params as { diagramId: string };
      const { diagramId } = params;

      if (!diagramId) {
        return reply.code(400).send({
          success: false,
          message: 'Diagram ID is required'
        });
      }

      const diagram = await this.diagramService.getDiagramById(diagramId, userId, request.server.prisma);

      return reply.send({
        success: true,
        data: diagram
      });
    } catch (error) {
      const errorMessage = (error as Error).message;

      if (errorMessage.includes('not found')) {
        return reply.code(404).send({
          success: false,
          message: 'Diagram not found'
        });
      }

      if (errorMessage.includes('Unauthorized')) {
        return reply.code(403).send({
          success: false,
          message: 'Access denied: This diagram does not belong to you'
        });
      }

      request.log.error({ error }, 'Error fetching diagram');
      return reply.code(500).send({
        success: false,
        message: 'Failed to fetch diagram'
      });
    }
  }

  /**
   * Get a diagram's full payload (mermaid + nodes + audio)
   * GET /api/v1/users/diagrams/:diagramId/content
   */
  async getDiagramContent(request: FastifyRequest, reply: FastifyReply) {
    try {
      const userId = request.dbUser?.userId;
      const params = request.params as { diagramId: string };
      const { diagramId } = params;

      if (!diagramId) {
        return reply.code(400).send({
          success: false,
          message: 'Diagram ID is required'
        });
      }

      if (!userId) {
        return reply.code(401).send({ error: 'User not authenticated' });
      }

      const diagram = await request.server.prisma.diagram.findFirst({
        where: { diagramId, userId },
        select: { diagramId: true }
      });

      if (!diagram) {
        return reply.code(404).send({
          success: false,
          message: 'Diagram not found'
        });
      }

      const payload = await this.diagramStorage.getDiagram(userId, diagramId);
      const audioMap = await this.ttsService.signAudioKeyMap(payload.audioKeyMap);
      const resolvedVoiceId = payload.voiceId || DEFAULT_MURF_VOICE_ID;

      return reply.send({
        diagramId,
        topic: payload.topic,
        voiceId: resolvedVoiceId,
        mermaid: payload.mermaid,
        nodes: payload.nodes,
        audioMap
      });
    } catch (error) {
      request.log.error({ error }, 'Error fetching diagram content');
      return reply.code(500).send({
        success: false,
        message: 'Failed to fetch diagram content'
      });
    }
  }
}
