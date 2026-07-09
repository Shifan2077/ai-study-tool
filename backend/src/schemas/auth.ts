import { z } from 'zod';

export const UserRoleSchema = z.enum(['STUDENT', 'TEACHER']);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const Auth0UserInfoSchema = z.object({
  sub: z.string(),
  email: z.string().email(),
  name: z.string().optional(),
  nickName: z.string().optional(),
  picture: z.string().url().optional(),
  provider: z.string()
});

export type Auth0UserInfo = z.infer<typeof Auth0UserInfoSchema>;

export const Auth0UserInfoWithEmail = Auth0UserInfoSchema.refine(
  (u) => !!u.email,
  { message: 'email is required' }
);
