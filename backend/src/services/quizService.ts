import type { RawQuizQuestion } from '../types/quiz.type.js';
import type { PrismaClient } from '@prisma/client';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { PromptTemplate } from '@langchain/core/prompts';
import { HybridRetriever } from '../services/rag-model/vectordb/hybridRetriever.js';
import { Pinecone } from '@pinecone-database/pinecone';
import type { Pinecone as PineconeType } from '@pinecone-database/pinecone';
import { ENV } from '../config/env-config.js';
import logger from '../utils/logger.js';
import { QuizQuestionArraySchema, type QuizQuestion, type QuizDifficulty } from '../schemas/quiz.js';

export class QuizService {
  private log = logger.child({ module: 'quiz-service' });
  private llm: ChatGoogleGenerativeAI;
  private retriever: HybridRetriever;
  private pinecone: PineconeType;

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
  }

  async generateQuiz(
    userId: string,
    documentId: string,
    fileName: string,
    count: number = 3,
    difficulty?: QuizDifficulty
  ): Promise<QuizQuestion[]> {
    this.log.info(
      `Generating ${count} quiz questions for user ${userId}, document ${documentId}, difficulty: ${difficulty || 'mixed'}`
    );

    const queryVariations = [
      'important facts and key information',
      'main concepts and fundamental principles',
      'critical procedures and methodologies',
      'significant relationships and comparisons',
      'practical applications and examples',
      'technical details and specifications'
    ];

    // retrieve diverse chunks for quiz
    const diverseChunks = await this.retriever.retrieveDiverseChunks(queryVariations, userId, documentId, 30, 15);

    if (diverseChunks.length === 0) {
      throw new Error('No chunks found for this document. Please ensure the document has been processed');
    }

    this.log.info(
      `Retrieved ${diverseChunks.length} diverse chunks from ${new Set(diverseChunks.map((c) => c.metadata.pageNumber)).size} pages`
    );

    const subject = fileName;
    // create prompt for quiz generation
    const quizPrompt = this.createQuizPrompt(subject, count, difficulty);

    const context = diverseChunks.map((c, idx) => `[Chunk ${idx + 1}, Page ${c.metadata.pageNumber}]:\n${c.content}`);

    const formattedPrompt = await quizPrompt.format({ context, count, difficulty: difficulty || 'mixed' });

    // llm call with retry logic
    let questions: QuizQuestion[] = [];
    let attempts = 0;
    const maxAttempts = 3;

    while (attempts < maxAttempts && questions.length === 0) {
      attempts++;
      this.log.debug(`Generation attempt ${attempts}/${maxAttempts}`);

      try {
        const response = await this.llm.invoke(formattedPrompt);
        const responseText = response.content as string;

        // Parse and validate JSON response
        questions = this.parseQuizQuestions(responseText, subject);

        if (questions.length === 0 && attempts < maxAttempts) {
          this.log.warn(`Attempt ${attempts} produced no valid questions, retrying...`);
          await new Promise((resolve) => setTimeout(resolve, 1000)); // Wait 1s before retry
        }
      } catch (error) {
        this.log.error({ error, attempt: attempts }, `Error in generation attempt ${attempts}`);
        if (attempts === maxAttempts) throw error;
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }
    this.log.info(`Successfully generated ${questions.length} quiz questions`);
    return questions;
  }

  async persistQuiz(
    prisma: PrismaClient,
    userId: string,
    documentId: string,
    difficulty: QuizDifficulty,
    questions: QuizQuestion[]
  ) {
    const createdQuiz = await prisma.quiz.create({
      data: {
        userId,
        documentId,
        difficulty,
        questions: {
          create: questions.map((question) => ({
            subject: question.subject,
            topic: question.topic,
            concept: question.concept,
            difficulty: question.difficulty,
            stem: question.stem,
            answer: question.answer,
            choices: {
              create: question.choices.map((choice) => ({
                label: choice.label,
                text: choice.text,
                helper: choice.helper ?? null
              }))
            }
          }))
        }
      }
    });

    return createdQuiz.quizId;
  }

  // create prompt for quiz generation
  private createQuizPrompt(subject: string, count: number, difficulty?: QuizDifficulty): PromptTemplate {
    const difficultyGuidance = difficulty
      ? `Focus on ${difficulty} difficulty level:
      ${this.getDifficultyGuidance(difficulty)}`
      : 'Mix difficulty levels: Foundation (basic knowledge), Core (understanding), Challenge (advanced application)';

    return PromptTemplate.fromTemplate(`
You are an expert educational assessment creator specializing in multiple-choice questions.
Your task is to create {count} high-quality quiz questions from the provided document content.

IMPORTANT INSTRUCTIONS:
1. Use ONLY information from the provided context - no external knowledge
2. Create diverse questions covering different topics and concepts from various document sections
3. Each question must have EXACTLY 4 answer choices (A, B, C, D)
4. Make all distractors (incorrect answers) plausible but clearly distinguishable from the correct answer
5. Ensure only ONE choice is correct
6. ${difficultyGuidance}
7. Vary question types: recall, comprehension, application, analysis
8. Write clear, unambiguous question stems
9. Avoid "all of the above" or "none of the above" options

REQUIRED OUTPUT FORMAT (JSON array):
[
  {{
    "subject": "${subject}",
    "topic": "Specific topic area from the document",
    "concept": "Specific concept being tested",
    "difficulty": "Foundation" | "Core" | "Challenge",
    "stem": "Clear question stem",
    "choices": [
      {{ "id": "A", "label": "A", "text": "First choice", "helper": "Optional hint or context" }},
      {{ "id": "B", "label": "B", "text": "Second choice", "helper": "Optional hint or context" }},
      {{ "id": "C", "label": "C", "text": "Third choice", "helper": "Optional hint or context" }},
      {{ "id": "D", "label": "D", "text": "Fourth choice", "helper": "Optional hint or context" }}
    ],
    "answer": "A" | "B" | "C" | "D"
  }}
]

Context from document:
{context}

Generate exactly {count} quiz questions as a valid JSON array. Output ONLY the JSON array, no additional text.
Ensure choices array has exactly 4 items with ids and labels: A, B, C, D.
The "answer" field must match one of the choice ids.
`);
  }

  // Get difficulty-specific guidance
  private getDifficultyGuidance(difficulty: QuizDifficulty): string {
    switch (difficulty) {
      case 'Foundation':
        return 'Basic recall and recognition of key facts and definitions';
      case 'Core':
        return 'Understanding concepts, explaining relationships, and applying knowledge';
      case 'Challenge':
        return 'Analysis, synthesis, evaluation, and complex problem-solving';
    }
  }

  // parse & validate quiz questions
  private parseQuizQuestions(responseText: string, subject: string): QuizQuestion[] {
    try {
      // Extract JSON from response (handle markdown code blocks)
      let jsonText = responseText.trim();

      // Remove markdown code blocks if present
      if (jsonText.startsWith('```')) {
        jsonText = jsonText
          .replace(/```json?\n?/g, '')
          .replace(/```\s*$/g, '')
          .trim();
      }

      // Parse JSON
      const parsed: unknown = JSON.parse(jsonText);

      // Validate with Zod schema
      const questions = QuizQuestionArraySchema.parse(parsed);

      // Ensure subject is set and choices are properly formatted
      return questions.map((q) => ({
        ...q,
        subject: q.subject || subject,
        choices: q.choices.map((c, idx) => ({
          id: c.id || String.fromCharCode(65 + idx), // A, B, C, D
          label: c.label || String.fromCharCode(65 + idx),
          text: c.text,
          helper: c.helper
        }))
      }));
    } catch (error) {
      if (error instanceof Error) {
        this.log.error({ errors: error.message }, 'Quiz validation error');
      } else if (error instanceof SyntaxError) {
        this.log.error({ message: error.message }, 'JSON parse error');
        this.log.debug({ rawResponse: responseText.substring(0, 500) }, 'Raw response');
      } else {
        this.log.error({ error }, 'Unexpected error parsing quiz questions');
      }

      // Try to salvage partial results with more lenient parsing
      return this.fallbackParse(responseText, subject);
    }
  }

  private fallbackParse(responseText: string, subject: string): QuizQuestion[] {
    this.log.warn('Attempting fallback parsing...');

    try {
      // Try to extract JSON objects even if array structure is broken
      const jsonObjectPattern = /\{[^{}]*"stem"[^{}]*"choices"[^{}]*\}/g;
      const matches = responseText.match(jsonObjectPattern);

      if (!matches) return [];

      const questions: QuizQuestion[] = [];

      for (const match of matches) {
        try {
          const obj = JSON.parse(match) as RawQuizQuestion;
          if (obj.stem && obj.choices && Array.isArray(obj.choices) && obj.answer) {
            // Ensure 4 choices
            if (obj.choices.length !== 4) continue;

            questions.push({
              subject: obj.subject || subject,
              topic: obj.topic || 'General',
              concept: obj.concept || obj.stem.substring(0, 50),
              difficulty: ['Foundation', 'Core', 'Challenge'].includes(obj.difficulty || '')
                ? (obj.difficulty as QuizDifficulty)
                : 'Core',
              stem: obj.stem,
              choices: obj.choices.map((c, idx) => ({
                id: c.id || String.fromCharCode(65 + idx),
                label: c.label || String.fromCharCode(65 + idx),
                text: c.text || '',
                helper: c.helper
              })),
              answer: obj.answer
            });
          }
        } catch {
          // Skip invalid objects
        }
      }

      this.log.info(`Fallback parsing recovered ${questions.length} quiz questions`);
      return questions;
    } catch (error) {
      this.log.error({ error }, 'Fallback parsing failed');
      return [];
    }
  }
}
