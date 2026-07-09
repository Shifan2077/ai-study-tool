import { z } from 'zod';

// Pagination query parameters schema
export const PaginationQuerySchema = z.object({
  page: z.number().int().min(1).default(1).optional(),
  limit: z.number().int().min(1).max(100).default(10).optional()
});

export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;
