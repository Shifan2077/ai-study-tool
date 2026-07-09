import { z } from 'zod';

export const PodcastStatusEnum = z.enum(['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED']);
export type PodcastStatus = z.infer<typeof PodcastStatusEnum>;

// Request schema for podcast creation
export const CreatePodcastRequestSchema = z.object({
  documentId: z.string().min(1, 'Document Id is required'),
  prompt: z
    .string()
    .min(5, 'Prompt must be at least 5 characters')
    .max(200, 'Prompt must be at most 500 characters')
    .trim(),
  voiceId: z.string().min(1, 'voiceId is required').optional()
});

export type CreatePodcastRequest = z.infer<typeof CreatePodcastRequestSchema>;

// Response schema for podcast creation
export const PodcastCreationResponseSchema = z.object({
  podcastId: z.string().uuid(),
  status: PodcastStatusEnum,
  documentId: z.string().uuid()
});

export type PodcastCreationResponse = z.infer<typeof PodcastCreationResponseSchema>;

// Response schema for podcast status
export const PodcastStatusResponseSchema = z.object({
  podcastId: z.string().uuid(),
  status: PodcastStatusEnum,
  audioUrl: z.string().url().nullable(),
  duration: z.number().int().positive().nullable(),
  createdAt: z.string().datetime(),
  voiceId: z.string().nullable().optional()
});

export type PodcastStatusResponse = z.infer<typeof PodcastStatusResponseSchema>;

// Response schema for user podcasts list
export const PodcastListItemSchema = z.object({
  podcastId: z.string().uuid(),
  documentId: z.string(),
  documentName: z.string(),
  status: PodcastStatusEnum,
  audioUrl: z.string().url().nullable(),
  duration: z.number().int().positive().nullable(),
  createdAt: z.string().datetime(),
  voiceId: z.string().nullable().optional()
});

export type PodcastListItem = z.infer<typeof PodcastListItemSchema>;

export const PodcastListResponseSchema = z.object({
  podcasts: z.array(PodcastListItemSchema),
  hasMore: z.boolean(),
  page: z.number().int().positive(),
  limit: z.number().int().positive()
});

export type PodcastListResponse = z.infer<typeof PodcastListResponseSchema>;
