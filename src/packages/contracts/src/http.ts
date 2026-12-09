import { z } from 'zod';

export const ROLES = ['user', 'facilitator', 'responder', 'admin'] as const;
export type Role = (typeof ROLES)[number];

export const TWO_FACTOR_REQUIRED = 'auth.two_factor_required';
export const REAUTH_REQUIRED = 'auth.reauth_required';

export const problemSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  code: z.string(),
  detail: z.string().optional(),
  instance: z.string().optional(),
});
export type Problem = z.infer<typeof problemSchema>;

export const cursorPage = <T extends z.ZodTypeAny>(item: T) =>
  z.object({ items: z.array(item), nextCursor: z.string().nullable() });
