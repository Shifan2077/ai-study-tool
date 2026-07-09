import { ChunkingService } from './rag-model/chunking/chunkingService.js';
import VectorDBService from './rag-model/vectordb/vectorDBService.js';
import { GenerationService } from './rag-model/generation/geminiService.js';
import { PdfParsing } from './rag-model/parsing/pdfParser.js';
import { ENV } from '../config/env-config.js';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import type { FastifyRequest } from 'fastify';
import logger from '../utils/logger.js';

export class RAGService {
  private log = logger.child({ module: 'rag-service' });
  private pdfParser: PdfParsing;
  private chunkingService: ChunkingService;
  private vectorDBService: VectorDBService;
  private generationService: GenerationService;
  private llm: ChatGoogleGenerativeAI;

  constructor() {
    this.pdfParser = new PdfParsing();
    this.chunkingService = new ChunkingService(ENV.HUGGING_FACE_API);
    this.vectorDBService = new VectorDBService();
    this.generationService = new GenerationService(this.vectorDBService.pinecone);

    // For non-RAG queries
    this.llm = new ChatGoogleGenerativeAI({
      model: 'gemini-2.5-flash',
      apiKey: ENV.GOOGLE_API_KEY,
      temperature: 0.3
    });
  }

  /* extract text from PDF
   * chunk the document
   * create embeddings and store in pinecone
   */
  async processDocument(
    filePath: string,
    fileName: string,
    userId: string
  ): Promise<{ success: boolean; chunksProcessed: number; fileName: string; documentId: string }> {
    try {
      this.log.info(`[RAG] Starting document processing for user ${userId}: ${filePath}`);

      // extract text from PDF
      const extractedDoc = await this.pdfParser.extractTextFromPDF(filePath, fileName);
      this.log.info(`[RAG] Extracted ${extractedDoc.pages.length} pages from ${extractedDoc.fileName}`);

      // create documentId
      const documentId = `${Date.now().toString()}_${extractedDoc.fileName}`;

      // chunk the document
      const chunks = await this.chunkingService.chunkDocument(extractedDoc, documentId);
      this.log.info(`[RAG] Created ${chunks.length} chunks`);

      // store vectors in pinecone
      await this.vectorDBService.upsertChunks(chunks, userId, documentId);
      this.log.info(`[RAG] Successfully stored ${chunks.length} chunks for user ${userId}`);
      return {
        success: true,
        chunksProcessed: chunks.length,
        fileName: extractedDoc.fileName,
        documentId
      };
    } catch (error) {
      this.log.error({ error }, '[RAG] Document processing failed:');
      throw new Error(`Document processing failed: ${(error as Error).message}`);
    }
  }

  // generate response using RAG (retrieves from user's documents)
  async generateResponse(
    question: string,
    userId: string,
    documentId: string,
    _filters?: { pageNumber?: number }
  ): Promise<string> {
    try {
      this.log.info(`[RAG] Generating response for user ${userId}: ${question}`);

      const response = await this.generationService.generateResponse(question, userId, documentId);

      return response;
    } catch (error) {
      this.log.error({ error }, '[RAG] Response generation failed:');
      throw new Error(`Failed to generate response: ${(error as Error).message}`);
    }
  }

  // simple chat without RAG (direct LLM query)
  async getAnswerFromModel(question: string): Promise<string> {
    try {
      this.log.info(`[RAG] Direct LLM query: ${question}`);
      // streamUsage option return usage data like token counts
      const response = await this.llm.invoke(question, { streamUsage: true });
      return response.content as string;
    } catch (error) {
      this.log.error({ error }, '[RAG] Direct LLM query failed:');
      throw new Error(`Failed to generate response: ${(error as Error).message}`);
    }
  }

  // Check if user has any documents in the vector database
  async hasUserDocuments(request: FastifyRequest, userId: string): Promise<boolean> {
    try {
      const userUploadedDocuments = await request.server.prisma.user.findUnique({
        where: { userId: userId },
        include: { documents: true }
      });
      return userUploadedDocuments!.documents.length > 0;
    } catch (error) {
      this.log.error({ error }, '[RAG] Failed to check user documents:');
      return false;
    }
  }
}
