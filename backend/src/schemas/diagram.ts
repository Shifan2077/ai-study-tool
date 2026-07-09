import { z } from 'zod';

export const GenerateDiagramFromDocumentSchema = z.object({
  documentId: z.string().min(1, 'Document ID is required'),
  prompt: z
    .string()
    .min(5, 'Prompt must be at least 5 characters')
    .max(200, 'Prompt must not exceed 200 characters')
    .trim(),
  topK: z.number().int().min(1).max(10).optional().default(5)
});

export type GenerateDiagramFromDocumentRequest = z.infer<typeof GenerateDiagramFromDocumentSchema>;

export const DiagramResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    diagramId: z.string(),
    mermaidCode: z.string(),
    summary: z.string(),
    createdAt: z.string()
  }),
  timestamp: z.string()
});

export type DiagramResponse = z.infer<typeof DiagramResponseSchema>;
