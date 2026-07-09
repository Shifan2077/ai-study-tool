import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { PromptTemplate } from '@langchain/core/prompts';
import { HybridRetriever } from './rag-model/vectordb/hybridRetriever.js';
import { Pinecone } from '@pinecone-database/pinecone';
import { ENV } from '../config/env-config.js';
import type { Pinecone as PineconeType } from '@pinecone-database/pinecone';
import logger from '../utils/logger.js';
import { FlashcardsArraySchema, type Flashcard, type FlashcardDifficulty } from '../schemas/flashcard.js';
import { ZodError } from 'zod';
import type { RawFlashcard } from '../types/flashcard.type.js';
import type { PrismaClient } from '@prisma/client';

type FlashcardDeckCreateClient = {
  create: (args: {
    data: {
      userId: string;
      documentId: string;
      difficulty: FlashcardDifficulty;
      flashcards: {
        create: Array<{
          deck: string;
          subject: string;
          question: string;
          answer: string;
          difficulty: FlashcardDifficulty;
        }>;
      };
    };
  }) => Promise<{ deckId: string }>;
};

export class FlashcardService {
  private log = logger.child({ module: 'flashcard-service' });
  private llm: ChatGoogleGenerativeAI;
  private retriever: HybridRetriever;
  private pinecone: PineconeType;

  constructor() {
    // Initialize Pinecone client
    this.pinecone = new Pinecone({
      apiKey: ENV.PINECONE_API_KEY
    });

    this.llm = new ChatGoogleGenerativeAI({
      model: 'gemini-2.5-flash',
      apiKey: ENV.GOOGLE_API_KEY,
      temperature: 0.7, // Higher temperature for variety
      topP: 0.95
    });

    this.retriever = new HybridRetriever(this.pinecone);
  }

  // generate flashcards from document using diverse chunk retrieval
  async generateFlashcards(
    userId: string,
    documentId: string,
    fileName: string,
    count: number = 10,
    difficulty?: FlashcardDifficulty
  ): Promise<Flashcard[]> {
    this.log.info(
      `Generating ${count} flashcards for user ${userId}, document ${documentId}, difficulty: ${difficulty || 'mixed'}`
    );

    // Define varied query strategies to retrieve diverse chunks
    const queryVariations = [
      'important definitions and terminology',
      'key concepts and main ideas',
      'critical facts and data points',
      'important procedures and processes',
      'significant examples and case studies',
      'fundamental principles and theories'
    ];

    // Retrieve diverse chunks (30 total, sample 15 for LLM)
    const chunks = await this.retriever.retrieveDiverseChunks(
      queryVariations,
      userId,
      documentId,
      30, // Total chunks to retrieve
      15 // Final diverse subset
    );

    if (chunks.length === 0) {
      throw new Error('No chunks found for this document. Please ensure the document has been processed.');
    }

    this.log.info(
      `Retrieved ${chunks.length} diverse chunks from ${new Set(chunks.map((c) => c.metadata.pageNumber)).size} pages`
    );

    // Extract deck/subject from filename (remove timestamp and extension)
    const deck = this.extractDeckName(fileName);
    const subject = deck;

    // Create specialized prompt for flashcard generation
    const prompt = this.createFlashcardPrompt(deck, subject, count, difficulty);

    // Format context from chunks
    const context = chunks
      .map((c, idx) => `[Chunk ${idx + 1}, Page ${c.metadata.pageNumber}]:\n${c.content}`)
      .join('\n\n---\n\n');

    const formattedPrompt = await prompt.format({ context, count, difficulty: difficulty || 'mixed' });

    // Call LLM with retry logic
    let flashcards: Flashcard[] = [];
    let attempts = 0;
    const maxAttempts = 3;

    while (attempts < maxAttempts && flashcards.length === 0) {
      attempts++;
      this.log.debug(`Generation attempt ${attempts}/${maxAttempts}`);

      try {
        const response = await this.llm.invoke(formattedPrompt);
        const responseText = response.content as string;

        // Parse and validate JSON response
        flashcards = this.parseFlashcards(responseText, deck, subject);

        if (flashcards.length === 0 && attempts < maxAttempts) {
          this.log.warn(`Attempt ${attempts} produced no valid flashcards, retrying...`);
          await new Promise((resolve) => setTimeout(resolve, 1000)); // Wait 1s before retry
        }
      } catch (error) {
        this.log.error({ error, attempt: attempts }, `Error in generation attempt ${attempts}`);
        if (attempts === maxAttempts) throw error;
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }

    this.log.info(`Successfully generated ${flashcards.length} flashcards`);
    return flashcards;
  }

  async storeFlashcards(
    prisma: PrismaClient,
    userId: string,
    documentId: string,
    difficulty: FlashcardDifficulty,
    flashcards: Flashcard[]
  ) {
    const deck = flashcards[0]?.deck || this.extractDeckName(String(documentId));

    const prismaFlashcard = prisma as unknown as { flashcardDeck: FlashcardDeckCreateClient };

    const createdDeck = await prismaFlashcard.flashcardDeck.create({
      data: {
        userId,
        documentId,
        difficulty,
        flashcards: {
          create: flashcards.map((card) => ({
            deck: card.deck || deck,
            subject: card.subject || deck,
            question: card.question,
            answer: card.answer,
            difficulty: card.difficulty
          }))
        }
      }
    });

    return createdDeck.deckId;
  }

  // create a prompt for flashcard generation
  private createFlashcardPrompt(
    deck: string,
    subject: string,
    count: number,
    difficulty?: FlashcardDifficulty
  ): PromptTemplate {
    const difficultyGuidance = difficulty
      ? `Focus on ${difficulty} difficulty level: ${this.getDifficultyGuidance(difficulty)}`
      : 'Mix difficulty levels: Easy (basic recall), Medium (understanding), Hard (application/analysis)';

    return PromptTemplate.fromTemplate(`
You are an expert educational content creator specializing in active recall flashcards.
Your task is to create {count} high-quality flashcards from the provided document content.

IMPORTANT INSTRUCTIONS:
1. Use ONLY information from the provided context - no external knowledge
2. Create diverse flashcards covering different topics and concepts from various document sections
3. Avoid redundancy - each flashcard should test a unique concept
4. ${difficultyGuidance}
5. Write clear, concise questions that test understanding
6. Provide complete, accurate answers based strictly on the context
7. Vary question formats: definitions, explanations, applications, comparisons

REQUIRED OUTPUT FORMAT (JSON array):
[
  {{
    "deck": "${deck}",
    "subject": "${subject}",
    "question": "Clear, specific question based on content",
    "answer": "Comprehensive answer from the context",
    "difficulty": "Easy" | "Medium" | "Hard"
  }}
]

Context from document:
{context}

Generate exactly {count} flashcards as a valid JSON array. Output ONLY the JSON array, no additional text.
`);
  }

  // get difficulty-specific guidance
  private getDifficultyGuidance(difficulty: FlashcardDifficulty): string {
    switch (difficulty) {
      case 'Easy':
        return 'Simple recall of basic facts, definitions, and terminology';
      case 'Medium':
        return 'Understanding of concepts, relationships, and explanations';
      case 'Hard':
        return 'Application, analysis, synthesis, and complex reasoning';
    }
  }

  // parse and validate flashcards from LLM response
  private parseFlashcards(responseText: string, deck: string, subject: string): Flashcard[] {
    try {
      let jsonText = responseText.trim();

      // remove markdown code blocks if present
      if (jsonText.startsWith('```')) {
        jsonText = jsonText
          .replace(/```json?\n?/g, '')
          .replace(/```\s*$/g, '')
          .trim();
      }
      const parsed: unknown = JSON.parse(jsonText);

      // validate with Zod schema
      const flashcards = FlashcardsArraySchema.parse(parsed);

      // ensure deck and subject are set (fallback to provided values)
      return flashcards.map((card) => ({
        ...card,
        deck: card.deck || deck,
        subject: card.subject || subject
      }));
    } catch (error) {
      if (error instanceof ZodError) {
        this.log.error({ errors: error.errors }, 'Flashcard validation error');
      } else if (error instanceof SyntaxError) {
        this.log.error({ message: error.message }, 'JSON parse error');
        this.log.debug({ rawResponse: responseText.substring(0, 500) }, 'Raw response');
      } else {
        this.log.error({ error }, 'Unexpected error parsing flashcards');
      }

      // Try to salvage partial results with more lenient parsing
      return this.fallbackParse(responseText, deck, subject);
    }
  }

  // fallback parsing for malformed JSON responses
  private fallbackParse(responseText: string, deck: string, subject: string): Flashcard[] {
    this.log.warn('Attempting fallback parsing...');

    try {
      const jsonObjectPattern = /\{[^{}]*"question"[^{}]*\}/g;
      const matches = responseText.match(jsonObjectPattern);

      if (!matches) return [];

      const flashcards: Flashcard[] = [];

      for (const match of matches) {
        try {
          const obj = JSON.parse(match) as RawFlashcard;
          if (obj.question && obj.answer) {
            flashcards.push({
              deck: obj.deck || deck,
              subject: obj.subject || subject,
              question: obj.question,
              answer: obj.answer,
              difficulty: ['Easy', 'Medium', 'Hard'].includes(obj.difficulty || '')
                ? (obj.difficulty as FlashcardDifficulty)
                : 'Medium'
            });
          }
        } catch {
          // Skip invalid objects
        }
      }

      this.log.info(`Fallback parsing recovered ${flashcards.length} flashcards`);
      return flashcards;
    } catch (error) {
      this.log.error({ error }, 'Fallback parsing failed');
      return [];
    }
  }

  // extract deck name from filename (remove timestamp and extension)
  private extractDeckName(fileName: string): string {
    // remove extension
    let name = fileName.replace(/\.[^/.]+$/, '');
    name = name.replace(/^\d+_/, '');
    name = name.replace(/[_-]/g, ' ');
    name = name
      .split(' ')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(' ');

    return name;
  }
}
