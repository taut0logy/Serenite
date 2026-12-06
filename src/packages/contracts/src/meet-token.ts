import { z } from 'zod';

export const JOIN_TOKEN_TTL_SECONDS = 120;

export const JoinTokenClaims = z
  .object({
    iss: z.literal('groups'),
    aud: z.literal('meet'),
    sub: z.string().min(1),
    jti: z.uuid(),
    iat: z.number().int(),
    exp: z.number().int(),
    occ: z.string().min(1),
    grp: z.string().min(1),
    name: z.string().min(1).max(40),
    role: z.enum(['facilitator', 'participant']),
    waitingRoom: z.literal('everyone'),
    capacity: z.number().int().min(3).max(12),
    starts: z.number().int(),
    ends: z.number().int(),
    hosted: z.boolean(),
  })
  .refine((c) => c.exp === c.iat + JOIN_TOKEN_TTL_SECONDS, 'exp must be iat + the token lifetime')
  .refine((c) => c.ends > c.starts, 'ends must be after starts');
export type JoinTokenClaims = z.infer<typeof JoinTokenClaims>;
