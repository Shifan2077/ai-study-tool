import { Pinecone } from '@pinecone-database/pinecone';
import { PineconeStore } from '@langchain/pinecone';
import { HuggingFaceInferenceEmbeddings } from '@langchain/community/embeddings/hf';
import { Document } from '@langchain/core/documents';
import { type Chunk } from '../chunking/chunkingService.js';
import { ENV } from '../../../config/env-config.js';
import logger from '../../../utils/logger.js';

export class VectorDBService {
  private log = logger.child({ module: 'vectorDb-service' });
  public pinecone: Pinecone;
  private pineconeIndexName = ENV.PINECONE_HOST_NAME;
  private embeddings: HuggingFaceInferenceEmbeddings;

  constructor() {
    this.pinecone = new Pinecone({
      apiKey: ENV.PINECONE_API_KEY
    });
    this.embeddings = new HuggingFaceInferenceEmbeddings({
      model: 'intfloat/multilingual-e5-base',
      apiKey: ENV.HUGGING_FACE_API,
      provider: 'hf-inference'
    });
  }

  async upsertChunks(chunks: Chunk[], userId: string, documentId: string): Promise<void> {
    try {
      const chunkDocs = chunks.map(
        (chunk) =>
          new Document({
            pageContent: chunk.content,
            metadata: {
              ...chunk.metadata,
              userId,
              pageNumber: chunk.metadata.pageNumber.toString(),
              documentId,
              id: chunk.id
            }
          })
      );
      await PineconeStore.fromDocuments(chunkDocs, this.embeddings, {
        pineconeIndex: this.pinecone.Index(this.pineconeIndexName)
      });

      this.log.info(`Upserted ${chunks.length} vectors for user ${userId}`);
    } catch (err) {
      this.log.error({ err }, 'Error upserting chunks to vectorDB:');
    }
  }

  async retrieveChunks(query: string, userId: string, k: number = 1): Promise<Chunk[]> {
    const vectorStore = await PineconeStore.fromExistingIndex(this.embeddings, {
      pineconeIndex: this.pinecone.Index(this.pineconeIndexName)
    });

    // apply filters but before index the metadata fields in the pinecone
    const results = await vectorStore.similaritySearch(query, k, { userId: userId });

    const finalChunks: Chunk[] = results.map((chunk) => ({
      id: chunk.id!,
      content: chunk.pageContent,
      metadata: {
        pageNumber: Number(chunk.metadata.pageNumber),
        source: chunk.metadata.source as string,
        chunkSize: Number(chunk.metadata.chunkSize),
        documentId: chunk.metadata.documentId as string
      }
    }));

    return finalChunks;
  }
}

export default VectorDBService;
