import { z } from 'zod';

const blob = z
  .string()
  .max(4096)
  .regex(/^[\w-]+$/);

export const wrappedKeySchema = z.object({
  version: z.number().int().min(1).max(2_147_483_647),
  passphraseWrapped: blob,
  recoveryWrapped: blob,
  salt: blob,
});

export type WrappedKey = z.infer<typeof wrappedKeySchema>;
