import { PDFLoader } from '@langchain/community/document_loaders/fs/pdf';
import { Document } from '@langchain/core/documents';
import logger from '../../../utils/logger.js';

// defining structured output for RAG model
export interface ExtractedDocument {
  fileName: string;
  pages: Array<{ pageNumber: number; content: string }>;
  fullText: string;
}

export class PdfParsing {
  async extractTextFromPDF(filePath: string, fileName: string): Promise<ExtractedDocument> {
    try {
      const s3FetchDocumentResponse = await fetch(filePath);
      if (s3FetchDocumentResponse.status !== 200) {
        logger.error({ status: s3FetchDocumentResponse.status, statusText: s3FetchDocumentResponse.statusText });
        throw new Error('Failed to fetch document from S3');
      }
      const pdfBuffer = Buffer.from(await s3FetchDocumentResponse.arrayBuffer());

      const loader = new PDFLoader(new Blob([pdfBuffer], { type: 'application/pdf' }), { splitPages: true }); // splits document by page automatically
      const docs: Document[] = await loader.load(); // each page is a document

      const pages = docs.map((doc, idx) => {
        const denoisedContent = doc.pageContent
          .replace(/\n\s*\n/g, '\n\n')
          .replace(/^\s+|\s+$/g, '')
          .trim();
        return {
          pageNumber: idx + 1,
          content: denoisedContent
        };
      });

      const fullText = pages.map((p) => p.content).join('\n\n --- Page Break --- \n\n');
      return { fileName: fileName, pages, fullText };
    } catch (err) {
      logger.error({ error: err, fileName: fileName }, 'Failed to extract text from PDF');
      throw new Error(`${(err as Error).message}. Tip: Try a simpler PDF export.`);
    }
  }
}

export default PdfParsing;
