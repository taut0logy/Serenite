import { isFreshSession } from '../domain/account.js';
import type { KeyMode, KeyVaultView, StoredKey } from '../domain/key-vault.js';
import type { Clock, KeySealer, KeyVault, SessionStart } from './ports.js';

export type PutKeyVaultResult =
  | { saved: true; from: KeyMode | null }
  | { saved: false; reason: 'reauthentication_required' | 'version_conflict' };

export async function putKeyVault(
  deps: { vault: KeyVault; sealer: KeySealer; sessionStart: SessionStart; clock: Clock },
  user: { userId: string; sessionId: string },
  input: KeyVaultView,
): Promise<PutKeyVaultResult> {
  const from = (await deps.vault.find(user.userId))?.mode ?? null;
  const switching = from !== null && from !== input.mode;
  if (switching) {
    const started = await deps.sessionStart(user.sessionId);
    if (!started || !isFreshSession(started, deps.clock())) {
      return { saved: false, reason: 'reauthentication_required' };
    }
  }
  const key: StoredKey =
    input.mode === 'managed'
      ? {
          mode: 'managed',
          version: input.version,
          ...(await deps.sealer.seal(user.userId, Buffer.from(input.masterKey, 'base64url'))),
        }
      : input;
  return (await deps.vault.save(user.userId, key, switching))
    ? { saved: true, from }
    : { saved: false, reason: 'version_conflict' };
}
