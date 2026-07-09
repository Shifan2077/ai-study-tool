import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { HuggingFaceInferenceEmbeddings } from '@langchain/community/embeddings/hf';
import { Document } from '@langchain/core/documents';
import { type ExtractedDocument } from '../parsing/pdfParser.js';
import { SemanticChunker } from './semanticChunker.js';
import { ENV } from '../../../config/env-config.js';
import logger from '../../../utils/logger.js';

export interface Chunk {
  id: string;
  content: string;
  metadata: {
    pageNumber: number;
    source: string;
    chunkSize: number;
    documentId: string;
  };
}

export class ChunkingService {
  private log = logger.child({ module: 'chunking-service' });
  private embeddings: HuggingFaceInferenceEmbeddings;
  private sentenceSplitter: RecursiveCharacterTextSplitter;

  constructor(hfAPI: string) {
    this.embeddings = new HuggingFaceInferenceEmbeddings({
      model: 'intfloat/multilingual-e5-base',
      apiKey: hfAPI || ENV.HUGGING_FACE_API,
      provider: 'hf-inference'
    });
    this.sentenceSplitter = new RecursiveCharacterTextSplitter({
      chunkSize: 1200,
      chunkOverlap: 100,
      separators: ['\n\n\n', '\n\n', '.\n\n', '.\n', '. ', '\n', ' ', '']
    });
  }

  async chunkDocument(doc: ExtractedDocument, documentId: string): Promise<Chunk[]> {
    const allChunks: Chunk[] = [];

    for (const page of doc.pages) {
      try {
        const sanitizedContent = this.sanitizeText(page.content);
        // converting the raw pages of a document from ExtractedDocument type to Document type for chunking
        const pageDocs: Document[] = [
          new Document({
            pageContent: sanitizedContent,
            metadata: { pageNumber: page.pageNumber, source: doc.fileName }
          })
        ];
        // this splits the page into sentences (sentence aware splits)
        const sentenceChunks = await this.sentenceSplitter.splitDocuments(pageDocs);

        // semantic chunking => embedd sentences -> calculate cosine similarity with neighbors -> merge if similar
        const semanticChunker = new SemanticChunker(this.embeddings, 0.3);
        const semanticChunks = await semanticChunker.splitDocuments(sentenceChunks);

        // format as Chunk with metadata
        for (let chunkIndex = 0; chunkIndex < semanticChunks.length; chunkIndex++) {
          const chunkContent = semanticChunks[chunkIndex]?.pageContent.trim();
          if (chunkContent!.length < 150) continue;

          allChunks.push({
            id: `${doc.fileName}_page${page.pageNumber}_chunk${chunkIndex}`,
            content: chunkContent!,
            metadata: {
              pageNumber: page.pageNumber,
              source: doc.fileName,
              chunkSize: chunkContent!.length,
              documentId
            }
          });
        }
      } catch (error) {
        this.log.warn(`Chunking failed for page ${page.pageNumber}: ${(error as Error).message}`);
        // Fallback: Naive split
        const sanitizedContent = this.sanitizeText(page.content);
        const fallbackChunks = this.naiveChunkPage(sanitizedContent, page.pageNumber, doc.fileName, documentId);
        allChunks.push(...fallbackChunks);
      }
    }
    this.log.info(
      `Chunked ${doc.fileName}: totalPages: ${doc.pages.length} ${allChunks.length} chunks, avg size ${Math.round(allChunks.reduce((sum, c) => sum + c.metadata.chunkSize, 0) / allChunks.length)} chars`
    );
    return allChunks;
  }

  private sanitizeText(text: string): string {
    return text
      .replace(/[\uD800-\uDFFF]/g, '')
      .replace(/\uFFFD/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // if chunking using langchain doesn't work -> fallback to this function
  private naiveChunkPage(content: string, pageNumber: number, source: string, documentId: string): Chunk[] {
    const chunks: Chunk[] = [];
    const sentences = content.split(/(?<=[.!?])\s+/);
    let current = '';
    for (const sent of sentences) {
      if ((current + sent).length > 800) {
        if (current) chunks.push(this.formatChunk(current, pageNumber, source, chunks.length, documentId));
        current = sent;
      } else {
        current += (current ? ' ' : '') + sent;
      }
    }
    if (current) chunks.push(this.formatChunk(current, pageNumber, source, chunks.length, documentId));
    return chunks;
  }

  private formatChunk(content: string, pageNum: number, source: string, idx: number, documentId: string): Chunk {
    const sanitizedContent = this.sanitizeText(content);
    return {
      id: `${source}_page${pageNum}_chunk${idx}`,
      content: sanitizedContent,
      metadata: {
        pageNumber: pageNum,
        source: source,
        chunkSize: sanitizedContent.length,
        documentId
      }
    };
  }
}
