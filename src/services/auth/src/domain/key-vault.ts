import { z } from 'zod';

const version = z.number().int().min(1).max(2_147_483_647);
const blob = z
  .string()
  .max(4096)
  .regex(/^[\w-]+$/);

export const wrappedKeySchema = z.object({
  version,
  passphraseWrapped: blob,
  recoveryWrapped: blob,
  salt: blob,
});

// 43 chars is 32 bytes; the last char may only carry 4 data bits.
export const managedKeySchema = z.object({
  version,
  masterKey: z.string().regex(/^[\w-]{42}[AEIMQUYcgkosw048]$/),
});

export const keyVaultSchema = z.discriminatedUnion('mode', [
  wrappedKeySchema.extend({ mode: z.literal('passphrase') }),
  managedKeySchema.extend({ mode: z.literal('managed') }),
]);

export type WrappedKey = z.infer<typeof wrappedKeySchema>;
export type ManagedKey = z.infer<typeof managedKeySchema>;
export type KeyVaultView = z.infer<typeof keyVaultSchema>;
export type KeyMode = KeyVaultView['mode'];

export interface SealedKey {
  keyId: string;
  sealed: Uint8Array;
}

export type StoredKey =
  ({ mode: 'passphrase' } & WrappedKey) | ({ mode: 'managed'; version: number } & SealedKey);
