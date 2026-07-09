import { z } from 'zod';


// enum for quiz difficulty
export const QuizDifficultyEnum = z.enum(['Foundation', 'Core', 'Challenge']);
export type QuizDifficulty = z.infer<typeof QuizDifficultyEnum>;


// request schema for quiz generation
export const QuizGenerationRequestSchema = z.object({
  documentId: z.string().min(1, 'Document Id is required'),
  count: z.number().int().min(1).max(20).default(3),
  difficulty: QuizDifficultyEnum.optional()
});

export type GenerateQuizRequestSchema = z.infer<typeof QuizGenerationRequestSchema>;

// choice schema
export const ChoiceSchema = z.object({
  id: z.string(),
  label: z.string(),
  text: z.string(),
  helper: z.string().optional(),
});

export type Choice = z.infer<typeof ChoiceSchema>;


// quiz question schema
export const QuizQuestionSchema = z.object({
  subject: z.string(), topic: z.string(),
  concept: z.string(),
  difficulty: QuizDifficultyEnum,
  stem: z.string(),
  choices: z.array(ChoiceSchema),
  answer: z.string()
});

export type QuizQuestion = z.infer<typeof QuizQuestionSchema>;

// llm response schema for array of quiz questions
export const QuizQuestionArraySchema = z.array(QuizQuestionSchema);


// response schema with id added
export const QuizQuestionResponseSchema = QuizQuestionSchema.extend({
  id: z.number(),
});

export type QuizQuestionResponse = z.infer<typeof QuizQuestionResponseSchema>;
