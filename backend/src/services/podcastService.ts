 
 
 
 
 
import type { PrismaClient } from '@prisma/client';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { PromptTemplate } from '@langchain/core/prompts';
import { HybridRetriever } from './rag-model/vectordb/hybridRetriever.js';
import { Pinecone } from '@pinecone-database/pinecone';
import { MurfTTSService } from './murfttsService.js';
import { ENV } from '../config/env-config.js';
import logger from '../utils/logger.js';
import { queueGeneratePodcast } from './jobs/generatePodcastJob.js';

export class PodcastService {
  private log = logger.child({ module: 'podcast-service' });
  private llm: ChatGoogleGenerativeAI;
  private retriever: HybridRetriever;
  private ttsService: MurfTTSService;
  private pinecone: Pinecone;

  constructor() {
    this.pinecone = new Pinecone({
      apiKey: ENV.PINECONE_API_KEY
    });

    this.llm = new ChatGoogleGenerativeAI({
      model: 'gemini-2.5-flash',
      apiKey: ENV.GOOGLE_API_KEY,
      temperature: 0.7
    });

    this.retriever = new HybridRetriever(this.pinecone);
    this.ttsService = new MurfTTSService();
  }

  async createPodcast(
    prisma: PrismaClient,
    userId: string,
    documentId: string,
    prompt: string,
    voiceId: string
  ): Promise<string> {
    this.log.info(`Creating podcast for user ${userId}, document ${documentId}`);

    // Create initial podcast record with PENDING status
    const podcast = await prisma.podcast.create({
      data: {
        userId,
        documentId,
        status: 'PENDING',
        voiceId
      }
    });

    const podcastId = podcast.podcastId;
    this.log.info(`Podcast created with ID: ${podcastId}, queuing generation job`);

    // Queue async job to generate podcast
    queueGeneratePodcast(podcastId, userId, documentId, prompt, voiceId, prisma);

    return podcastId;
  }

  async getPodcastStatus(prisma: PrismaClient, podcastId: string) {
    const podcast = await prisma.podcast.findUnique({
      where: { podcastId },
      select: {
        podcastId: true,
        status: true,
        audioUrl: true,
        duration: true,
        createdAt: true,
        voiceId: true
      }
    });

    if (!podcast) {
      throw new Error(`Podcast not found: ${podcastId}`);
    }

    return podcast;
  }

  async generateSummary(
    userId: string,
    documentId: string,
    prompt: string
  ): Promise<{
    summary: string;
    wordCount: number;
  }> {
    this.log.info(`Generating summary for user ${userId}, document ${documentId}: "${prompt}"`);

    // Retrieve relevant chunks based on user query
    const chunks = await this.retriever.retrieveDiverseChunks(
      [prompt, `${prompt} examples`, `${prompt} explained`, `${prompt} definition`],
      userId,
      documentId,
      50, // Retrieve up to 50 chunks initially
      15 // Use up to 15 in final summary
    );

    if (chunks.length === 0) {
      throw new Error('No relevant content found in document');
    }

    this.log.info(
      `Retrieved ${chunks.length} chunks from ${new Set(chunks.map((c) => c.metadata.pageNumber)).size} pages`
    );

    // Generate conversational summary using LLM
    // Note: Keep under 3000 characters for Murf API limit
    const summaryPrompt = PromptTemplate.fromTemplate(`
Create a 1-3 minute educational audio summary (about 200-600 words) about a specific concept from a document.

User's audio summary topic: {prompt}

Document content (extracted chunks):
{context}

IMPORTANT INSTRUCTIONS:
1. Write in a clear, conversational, educational tone
2. Focus directly on the user's requested concept - get straight to the point
3. Include main points, examples, and practical applications
4. Use ONLY information from the provided context - no external knowledge
5. Structure: Start directly with the main topic → Explain key concepts → Provide examples → Summarize key takeaways
6. Keep concise: approximately 200-600 words, max 3000 characters
7. Use clear language accessible to students
8. ABSOLUTELY NO podcast greetings or intros like: "Hi", "Welcome", "Hello there", "Thanks for listening", "In today's episode", "We're diving into", "Let's explore"
9. DO NOT add music cues, narrator directions, or podcast-style formatting
10. Start immediately with the educational content with just a simple welcome - no introductory remarks

Output ONLY the educational content, no additional formatting, instructions, or metadata.
`);

    const context = chunks.map((c) => `[Page ${c.metadata.pageNumber}]: ${c.content}`).join('\n\n---\n\n');

    let summary = '';
    let attempts = 0;
    const maxAttempts = 3;

    while (attempts < maxAttempts && !summary) {
      attempts++;
      this.log.debug(`Summary generation attempt ${attempts}/${maxAttempts}`);

      try {
        const formattedPrompt = await summaryPrompt.format({ context, prompt });
        const response = await this.llm.invoke(formattedPrompt);
        summary = response.content as string;

        if (!summary || summary.length < 100) {
          this.log.warn(`Attempt ${attempts} produced insufficient summary, retrying...`);
          summary = '';
          if (attempts < maxAttempts) {
            await new Promise((resolve) => setTimeout(resolve, 1000));
          }
        }
      } catch (error) {
        this.log.error({ error, attempt: attempts }, `Error in summary generation attempt`);
        if (attempts === maxAttempts) throw error;
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }

    const wordCount = summary.split(/\s+/).length;
    this.log.info(`Successfully generated summary: ${wordCount} words`);

    return { summary, wordCount };
  }

  async generateAndUploadAudio(
    summary: string,
    podcastId: string,
    voiceId: string
  ): Promise<{
    audioUrl: string;
    duration: number;
  }> {
    this.log.info(`Generating audio for podcast ${podcastId} via Murf AI`);

    // Generate audio - Murf returns audioFile URL directly (synchronous)
    const audioUrl = await this.ttsService.generateAudio(summary, voiceId);

    this.log.info(`Successfully generated audio for podcast ${podcastId}, audio_url: ${audioUrl}`);

    // Calculate duration
    const duration = this.ttsService.calculateApproximateDuration(summary);

    return { audioUrl, duration };
  }

  async getUserPodcasts(prisma: PrismaClient, userId: string, limit: number = 10, page: number = 1) {
    const skip = (page - 1) * limit;

    const podcasts = await prisma.podcast.findMany({
      where: { userId },
      include: {
        doc: {
          select: { fileName: true }
        }
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit + 1 // Fetch one extra to determine if there are more
    });

    const hasMore = podcasts.length > limit;
    const data = podcasts.slice(0, limit);

    return {
      podcasts: data.map((podcast) => ({
        podcastId: podcast.podcastId,
        documentId: podcast.documentId,
        documentName: podcast.doc.fileName,
        status: podcast.status,
        audioUrl: podcast.audioUrl,
        duration: podcast.duration,
        createdAt: podcast.createdAt,
        voiceId: podcast.voiceId ?? null
      })),
      hasMore,
      page,
      limit
    };
  }
}
