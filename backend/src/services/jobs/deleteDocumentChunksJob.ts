import logger from '../../utils/logger.js';
import VectorDBService from '../rag-model/vectordb/vectorDBService.js';

const log = logger.child({ module: 'delete-document-chunks-job' });

export function queueDeleteDocumentChunks(documentId: string): void {
  setImmediate(() => {
    void (async () => {
      try {
        log.info(`Starting async cleanup of Pinecone chunks for document ${documentId}`);

        const vectorDBService = new VectorDBService();

        const index = vectorDBService.pinecone.Index('documents');

        const deleteResponse = await index.deleteMany({
          documentId: documentId
        });

        log.info({ deleteResponse }, `Successfully deleted Pinecone chunks for document ${documentId}`);
      } catch (error: unknown) {
        const err = error instanceof Error ? error : new Error(String(error));

        log.error(
          { err },
          `Error deleting Pinecone chunks for document ${documentId}. Chunks may need manual cleanup.`
        );
      }
    })();
  });
}
