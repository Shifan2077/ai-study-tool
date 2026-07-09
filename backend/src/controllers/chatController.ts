import type { FastifyRequest, FastifyReply } from 'fastify';
import { RAGService } from '../services/ragService.js';

interface ChatRequest {
  userQuestion: string;
  pageNumber?: number;
  documentId: string;
}

export class ChatController {
  private ragService: RAGService;

  constructor() {
    this.ragService = new RAGService();
  }

  // handle RAG-based chat (uses user's uploaded documents)
  async handleRAGChat(request: FastifyRequest, reply: FastifyReply) {
    try {
      const { userQuestion, documentId } = request.body as ChatRequest;

      if (userQuestion.trim().length === 0 || documentId.trim().length === 0) {
        return reply.code(400).send({
          success: false,
          message: 'Both Question and documentId are required'
        });
      }

      // Get userId from JWT token (extract from request.user after authentication)
      const userId = request.dbUser.userId;

      // Check if user has documents
      const hasDocuments = await this.ragService.hasUserDocuments(request, userId);

      if (!hasDocuments) {
        return reply.code(400).send({
          success: false,
          message: 'No documents found. Please upload a document first to use RAG-based chat.'
        });
      }

      // Build filters if pageNumber is provided
      // const filters = pageNumber ? { pageNumber } : undefined;

      // Generate response using RAG
      const response = await this.ragService.generateResponse(userQuestion, userId, documentId);

      return reply.send({
        success: true,
        data: {
          question: userQuestion,
          answer: response,
          mode: 'rag',
          documentId,
          // filters: filters || null,
          timestamp: new Date().toISOString()
        }
      });
    } catch (error) {
      request.log.error({ error }, 'Error in RAG chat endpoint');
      return reply.code(500).send({
        success: false,
        message: `Failed to generate response: ${(error as Error).message}`
      });
    }
  }

  //  handle direct LLM chat (no document context)
  async handleDirectChat(request: FastifyRequest, reply: FastifyReply) {
    try {
      const { userQuestion } = request.body as ChatRequest;

      if (!userQuestion || userQuestion.trim().length === 0) {
        return reply.code(400).send({
          success: false,
          message: 'Question is required'
        });
      }

      const response = await this.ragService.getAnswerFromModel(userQuestion);

      return reply.send({
        success: true,
        data: {
          question: userQuestion,
          answer: response,
          mode: 'direct',
          timestamp: new Date().toISOString()
        }
      });
    } catch (error) {
      request.log.error({ error }, 'Error in direct chat endpoint');
      return reply.code(500).send({
        success: false,
        message: `Failed to generate response: ${(error as Error).message}`
      });
    }
  }
}
