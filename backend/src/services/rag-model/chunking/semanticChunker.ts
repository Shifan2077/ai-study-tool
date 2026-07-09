import { Embeddings } from '@langchain/core/embeddings';
import { Document } from '@langchain/core/documents';

export interface Sentence {
  text: string;
  embedding: number[];
}

export function cosineSimilarity(vecA: number[], vecB: number[]): number {
  const dot = vecA.reduce((sum, a, i) => sum + a * vecB[i]!, 0);
  const normA = Math.sqrt(vecA.reduce((sum, a) => sum + a * a, 0));
  const normB = Math.sqrt(vecB.reduce((sum, b) => sum + b * b, 0));
  return dot / (normA * normB) || 0; // Avoid div-by-zero
}

export class SemanticChunker {
  private embeddings: Embeddings;
  private threshold: number = 0.7;
  private groupSize: number = 10;

  constructor(embeddings: Embeddings, threshold?: number, groupSize?: number) {
    this.embeddings = embeddings;
    if (threshold) this.threshold = threshold;
    if (groupSize) this.groupSize = groupSize;
  }

  async splitDocuments(docs: Document[]): Promise<Document[]> {
    const chunks: Document[] = [];
    for (const doc of docs) {
      // const sentences = this.extractSentences(doc.pageContent);
      // const embeds = await this.embedSentences(sentences.map((s) => s));

      const rawSentences = this.extractSentences(doc.pageContent);
      // group sentences to minimize the API calls
      const sentenceGroups = this.groupSentences(rawSentences);
      if (sentenceGroups.length === 0) continue;
      const embeds = await this.embedSentences(sentenceGroups);

      // If embeddings are empty, skip semantic chunking
      if (embeds.length === 0 || embeds.length !== sentenceGroups.length) {
        continue;
      }

      let currentChunk: string[] = [sentenceGroups[0]!];
      for (let i = 1; i < sentenceGroups.length; i++) {
        const prevEmbed = embeds[i - 1];
        const currentEmbed = embeds[i];
        if (!prevEmbed || !currentEmbed) continue; // Skip if embeddings missing
        const sim = cosineSimilarity(prevEmbed, currentEmbed);
        const potentialChunk = currentChunk.join(' ') + ' ' + sentenceGroups[i];
        if (sim > this.threshold && potentialChunk.length < 1000) {
          currentChunk.push(sentenceGroups[i]!);
        } else {
          const chunkText = currentChunk.join(' ');
          chunks.push(
            new Document({
              pageContent: chunkText,
              metadata: doc.metadata
            })
          );
          currentChunk = [currentChunk[currentChunk.length - 1]!, sentenceGroups[i]!];
        }
      }
      if (currentChunk.length > 0) {
        chunks.push(
          new Document({
            pageContent: currentChunk.join(' '),
            metadata: doc.metadata
          })
        );
      }
    }
    return chunks.filter((c) => c.pageContent.length > 50);
  }

  private groupSentences(sentences: string[]): string[] {
    const grouped: string[] = [];
    let currentGroup: string[] = [];
    for (const sent of sentences) {
      if (!sent || sent.trim().length === 0) continue;
      currentGroup.push(sent);
      if (currentGroup.length >= this.groupSize) {
        grouped.push(currentGroup.join(' '));
        currentGroup = [];
      }
    }
    if (currentGroup.length > 0) {
      grouped.push(currentGroup.join(' '));
    }
    return grouped;
  }

  private extractSentences(text: string): string[] {
    return text
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s);
  }

  private async embedSentences(texts: string[]): Promise<number[][]> {
    const validTexts = texts.filter((text) => text && text.trim().length > 0);
    if (validTexts.length === 0) {
      return [];
    }
    try {
      const vectorData = await this.embeddings.embedDocuments(texts);
      return vectorData;
    } catch (error) {
      throw new Error(`Embedding failed: ${(error as Error).message}`);
    }
  }
}
