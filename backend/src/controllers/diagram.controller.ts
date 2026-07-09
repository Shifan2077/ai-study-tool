import type { FastifyRequest, FastifyReply } from 'fastify';
import { generateDiagramFromGemini } from '../services/gemini.service.js';
import { TTSService } from '../services/tts.service.js';
import { HybridRetriever } from '../services/rag-model/vectordb/hybridRetriever.js';
import VectorDBService from '../services/rag-model/vectordb/vectorDBService.js';
import logger from '../utils/logger.js';

export class DiagramController {
  private log = logger.child({ module: 'diagram-controller' });
  private vectorDBService: VectorDBService;
  private ttsService: TTSService;

  constructor() {
    this.vectorDBService = new VectorDBService();
    this.ttsService = new TTSService();
  }

  async createDiagram(request: FastifyRequest, reply: FastifyReply) {
    const { query, documentId } = request.body as { query: string; documentId: string };

    if (!query?.trim()) {
      return reply.code(400).send({ error: 'Query is required' });
    }

    if (!documentId?.trim()) {
      return reply.code(400).send({ error: 'DocumentId is required' });
    }

    // Get userId from JWT claims (via auth plugin)
    const userId = request.user?.sub;
    if (!userId) {
      return reply.code(401).send({ error: 'User not authenticated' });
    }

    this.log.info(`Generating diagram for user ${userId}, doc: ${documentId}, query: ${query}`);

    // Retrieve relevant chunks from document
    const retriever = new HybridRetriever(this.vectorDBService.pinecone);
    const chunks = await retriever.retrieveChunks(query, userId, documentId, {}, 10);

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
    const audioMap = await this.ttsService.generateTtsAudio(diagram.nodes);

    return reply.send({
      mermaid: diagram.mermaid,
      nodes: diagram.nodes,
      audioMap,
      chunksUsed: chunks.length
    });
  }
}
