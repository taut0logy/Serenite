import { z } from 'zod';

const payload = z.object({ email: z.email(), updateTo: z.email().optional() });

// Reads the claims of a verification token Better Auth just issued or verified; no trust is placed in it.
export function changeTarget(token: unknown): { email: string; updateTo: string } | null {
  if (typeof token !== 'string') return null;
  try {
    const parsed = payload.parse(
      JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString()),
    );
    return parsed.updateTo ? { email: parsed.email, updateTo: parsed.updateTo } : null;
  } catch {
    return null;
  }
}
