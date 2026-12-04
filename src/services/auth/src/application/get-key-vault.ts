import type { KeyVaultView } from '../domain/key-vault.js';
import type { KeySealer, KeyVault } from './ports.js';

export async function getKeyVault(
  deps: { vault: KeyVault; sealer: KeySealer },
  userId: string,
): Promise<KeyVaultView | null> {
  const key = await deps.vault.find(userId);
  if (key?.mode !== 'managed') return key;
  const masterKey = Buffer.from(await deps.sealer.open(userId, key)).toString('base64url');
  return { mode: 'managed', version: key.version, masterKey };
}
