import { PineconeStore } from '@langchain/pinecone';
import { HuggingFaceInferenceEmbeddings } from '@langchain/community/embeddings/hf';
import { BM25Retriever } from '@langchain/community/retrievers/bm25'; // Keyword retriever
import { type Chunk } from '../chunking/chunkingService.js';
import { ENV } from '../../../config/env-config.js';
import type { Pinecone } from '@pinecone-database/pinecone';
import logger from '../../../utils/logger.js';

export class HybridRetriever {
  private log = logger.child({ module: 'hybrid-retriever-service' });
  private embeddings: HuggingFaceInferenceEmbeddings;
  private indexName = ENV.PINECONE_HOST_NAME;
  private pinecone: Pinecone;

  constructor(pinecone: Pinecone) {
    this.embeddings = new HuggingFaceInferenceEmbeddings({
      model: 'intfloat/multilingual-e5-base',
      apiKey: ENV.HUGGING_FACE_API,
      provider: 'hf-inference'
    });
    this.pinecone = pinecone;
  }

  async retrieveChunks(
    query: string,
    userId: string,
    documentId: string,
    _filters?: { pageNumber?: number },
    k: number = 10
  ): Promise<Chunk[]> {
    const vectorStore = await PineconeStore.fromExistingIndex(this.embeddings, {
      pineconeIndex: this.pinecone.Index(this.indexName)
    });

    // vector search (semantic)
    const semanticSearchResults = await vectorStore.similaritySearchWithScore(query, k, {
      userId: userId,
      documentId: documentId
    });
    const semanticSearchResultsDocs = semanticSearchResults.map(([doc, score]) => ({
      doc,
      score: 1 - score // normalize (higher = better)
    }));

    // keyword search (BM25 on all chunks—load from Pinecone)
    const getAllChunksForBM25Wordsearch = await vectorStore.similaritySearch(query, 50, {
      userId: userId,
      documentId: documentId
    }); // Fetch user's chunks
    const bm25Retriever = new BM25Retriever({
      docs: getAllChunksForBM25Wordsearch,
      k // Keyword top-k
    });
    const keywordSearchResults = await bm25Retriever.getRelevantDocuments(query);
    const keywordResultWithScore = keywordSearchResults.map((doc, index) => ({
      doc,
      score: 1 / (60 + index + 1) // RRF formula
    })); // weight keyword lower than semantic

    // combine both results & rank (simple reciprocal rank fusion—add scores, dedup)
    const combinedSemanticKeywordSearchResults = [...semanticSearchResultsDocs, ...keywordResultWithScore];
    // converting retrieved chunks type from Document to Chunk
    const finalChunks = combinedSemanticKeywordSearchResults.reduce(
      (acc, { doc, score }) => {
        const id = doc.metadata.id as string;
        if (!acc[id])
          acc[id] = {
            chunk: {
              id,
              content: doc.pageContent,
              metadata: {
                pageNumber: Number(doc.metadata.pageNumber),
                source: doc.metadata.source as string,
                chunkSize: Number(doc.metadata.chunkSize),
                documentId: doc.metadata.documentId as string
              }
            },
            score: 0
          };
        acc[id].score += score; // sum weights of semantic and keyword search scores
        return acc;
      },
      {} as Record<string, { chunk: Chunk; score: number }>
    );

    // sort by score, take top-k, filter threshold (e.g., >0.5 for relevance)
    const finalRankedChunks = Object.values(finalChunks)
      .filter((s) => s.score > 0.1) // chunk score must be atleast >0.1
      .sort((a, b) => b.score - a.score) // rank highest score chunk first
      .slice(0, k) // return k results
      .map((s) => s.chunk); // discard score property

    this.log.info(
      `Hybrid retrieved ${finalRankedChunks.length} chunks (top score: ${Math.max(...Object.values(finalChunks).map((s) => s.score))})`
    );
    return finalRankedChunks;
  }

  // retrieve diverse chunks using query variations for generating flashcards and quizzes
  async retrieveDiverseChunks(
    queryVariations: string[],
    userId: string,
    documentId: string,
    totalChunks: number = 30,
    finalSubset: number = 15
  ): Promise<Chunk[]> {
    this.log.info(
      `Retrieving diverse chunks: ${totalChunks} total, ${finalSubset} final subset, ${queryVariations.length} query variations`
    );

    const allChunks: Map<string, { chunk: Chunk; score: number; queryIndex: number }> = new Map();

    // retrieve chunks for each query
    const chunksPerQuery = Math.ceil(totalChunks / queryVariations.length);

    for (let i = 0; i < queryVariations.length; i++) {
      const query = queryVariations[i];
      this.log.debug(`Query variation ${i + 1}/${queryVariations.length}: "${query}"`);

      const chunks = await this.retrieveChunks(query!, userId, documentId, undefined, chunksPerQuery);

      // add chunks with metadata about which query retrieved them
      chunks.forEach((chunk, index) => {
        const existing = allChunks.get(chunk.id);
        // filter chunks with highest scores
        if (!existing || existing.score < 1 / (index + 1)) {
          allChunks.set(chunk.id, {
            chunk,
            score: 1 / (index + 1),
            queryIndex: i
          });
        }
      });
    }
    const allChunksArray = Array.from(allChunks.values());
    this.log.info(`Retrieved ${allChunksArray.length} unique chunks from all queries`);

    // applying diversity sampling to select chunks from different pages
    const diverseChunks = this.applyDiversitySampling(allChunksArray, finalSubset);

    this.log.info(
      `Final diverse set: ${diverseChunks.length} chunks from ${new Set(diverseChunks.map((c) => c.metadata.pageNumber)).size} different pages`
    );

    return diverseChunks;
  }

  // diversity sampling to select chunks from different pages of document
  private applyDiversitySampling(
    chunks: Array<{ chunk: Chunk; score: number; queryIndex: number }>,
    targetCount: number
  ): Chunk[] {
    if (chunks.length <= targetCount) {
      return chunks.map((c) => c.chunk);
    }

    const chunksByPage = chunks.reduce(
      (acc, item) => {
        const page = item.chunk.metadata.pageNumber;
        if (!acc[page]) acc[page] = [];
        acc[page].push(item);
        return acc;
      },
      {} as Record<number, Array<{ chunk: Chunk; score: number; queryIndex: number }>>
    );
    Object.values(chunksByPage).forEach((pageList) => {
      pageList.sort((a, b) => b.score - a.score);
    });

    const pages = Object.keys(chunksByPage).map(Number);
    const selected: Chunk[] = [];

    // round robin for selecting chunks from different pages
    let pageIndex = 0;
    while (selected.length < targetCount && pages.length > 0) {
      const currentPage = pages[pageIndex % pages.length];
      const pageChunks = chunksByPage[currentPage!];

      if (pageChunks && pageChunks.length > 0) {
        // select highest scoring chunk from the page
        const bestChunk = pageChunks.shift()!;
        selected.push(bestChunk.chunk);

        // remove page if no more chunks
        if (pageChunks.length === 0) {
          pages.splice(pageIndex % pages.length, 1);
          if (pages.length === 0) break;
        } else {
          pageIndex++;
        }
      } else {
        pageIndex++;
      }
    }
    // If we still need more chunks, add remaining by score
    if (selected.length < targetCount) {
      const remaining = chunks
        .filter((c) => !selected.some((s) => s.id === c.chunk.id))
        .sort((a, b) => b.score - a.score)
        .slice(0, targetCount - selected.length)
        .map((c) => c.chunk);

      selected.push(...remaining);
    }
    return selected;
  }
}

export default HybridRetriever;
