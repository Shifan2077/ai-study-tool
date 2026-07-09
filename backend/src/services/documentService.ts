import logger from '../utils/logger.js';
import type { PrismaClient } from '@prisma/client';
import { queueDeleteDocumentChunks } from './jobs/deleteDocumentChunksJob.js';

export class DocumentService {
  private log = logger.child({ module: 'document-service' });

  /**
   * List documents for a user with pagination
   */
  async listUserDocuments(
    userId: string,
    page: number = 1,
    limit: number = 10,
    prisma: PrismaClient
  ): Promise<{ documents: Array<{ documentId: string; fileName: string; uploadedAt: Date }>; hasMore: boolean }> {
    try {
      this.log.info(`Listing documents for user ${userId}, page: ${page}, limit: ${limit}`);

      const skip = (page - 1) * limit;
      const take = limit + 1; // Fetch one extra to determine if there are more results

      // Fetch documents with pagination
      const documents = await prisma.document.findMany({
        where: { userId },
        select: {
          documentId: true,
          fileName: true,
          uploadedAt: true
        },
        orderBy: { uploadedAt: 'desc' },
        skip,
        take
      });

      // Check if there are more results
      let hasMore = false;
      if (documents.length > limit) {
        hasMore = true;
        documents.pop(); // Remove the extra document
      }

      this.log.info(`Retrieved ${documents.length} documents for user ${userId}`);

      return {
        documents,
        hasMore
      };
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      this.log.error({ err }, 'Error listing user documents');
      throw err;
    }
  }

  /**
   * Delete a document and queue async Pinecone cleanup
   */
  async deleteDocument(documentId: string, userId: string, prisma: PrismaClient): Promise<void> {
    try {
      this.log.info(`Deleting document ${documentId} for user ${userId}`);

      const document = await prisma.document.findUnique({
        where: { documentId },
        select: { userId: true }
      });

      if (!document) {
        throw new Error('Document not found');
      }

      if (document.userId !== userId) {
        throw new Error('Unauthorized: Document does not belong to user');
      }

      await prisma.document.delete({
        where: { documentId }
      });

      this.log.info(`Document ${documentId} deleted from database`);

      // Fire-and-forget background cleanup
      queueDeleteDocumentChunks(documentId);

      this.log.info(`Document ${documentId} deletion completed successfully`);
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      this.log.error({ err }, `Error deleting document ${documentId}`);
      throw err;
    }
  }
}
