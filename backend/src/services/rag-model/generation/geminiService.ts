import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { PromptTemplate } from '@langchain/core/prompts';
import { HybridRetriever } from '../vectordb/hybridRetriever.js';
import { ENV } from '../../../config/env-config.js';
import type { Pinecone } from '@pinecone-database/pinecone';
import logger from '../../../utils/logger.js';

export class GenerationService {
  private log = logger.child({ module: 'gemini-service' });
  private llm: ChatGoogleGenerativeAI;
  private retriever: HybridRetriever;

  constructor(pineconeClient: Pinecone) {
    this.llm = new ChatGoogleGenerativeAI({
      model: 'gemini-2.5-flash',
      apiKey: ENV.GOOGLE_API_KEY,
      temperature: 0.3
    });

    this.retriever = new HybridRetriever(pineconeClient);
  }

  async generateResponse(query: string, userId: string, documentId: string): Promise<string> {
    // Retrieve hybrid chunks
    const chunks = await this.retriever.retrieveChunks(query, userId, documentId);

    // Prompt: Grounds in chunks, tutor-style for explanations/Mermaid ideas
    const prompt = PromptTemplate.fromTemplate(`
      You are an engaging AI tutor explaining concepts from student-uploaded documents.
      Use ONLY the following context - no external info. Be clear, concise, and educational.

      Context: {context}

      Question: {question}

      Tutor Response: 
    `);

    // Format & call LLM (manual for custom retriever)
    const context = chunks.map((c) => c.content).join('\n\n---\n\n');
    const formattedPrompt = await prompt.format({ context, question: query });
    const response = await this.llm.invoke(formattedPrompt); // Gemini call
    const responseText = response.content as string;

    this.log.info(
      `Gemini generated for user ${userId} on document ${documentId}: ${responseText.substring(0, 200)}... (from ${chunks.length} chunks)`
    );
    return responseText;
  }
}
