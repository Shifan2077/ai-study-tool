import { z } from 'zod';

// Enum for flashcard difficulty matching frontend
export const FlashcardDifficultyEnum = z.enum(['Easy', 'Medium', 'Hard']);
export type FlashcardDifficulty = z.infer<typeof FlashcardDifficultyEnum>;

// Request schema for generating flashcards
export const GenerateFlashcardsRequestSchema = z.object({
  documentId: z.string().min(1, 'Document ID is required'),
  count: z.number().int().min(1).max(20).default(10),
  difficulty: FlashcardDifficultyEnum.optional()
});

export type GenerateFlashcardsRequest = z.infer<typeof GenerateFlashcardsRequestSchema>;

// LLM response schema for a single flashcard
export const FlashcardSchema = z.object({
  deck: z.string(),
  subject: z.string(),
  question: z.string(),
  answer: z.string(),
  difficulty: FlashcardDifficultyEnum
});

export type Flashcard = z.infer<typeof FlashcardSchema>;

// LLM response schema for array of flashcards
export const FlashcardsArraySchema = z.array(FlashcardSchema);

// Response schema with ID added
export const FlashcardResponseSchema = FlashcardSchema.extend({
  id: z.number()
});

export type FlashcardResponse = z.infer<typeof FlashcardResponseSchema>;
