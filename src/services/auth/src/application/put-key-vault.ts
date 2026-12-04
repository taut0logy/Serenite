import type { WrappedKey } from '../domain/key-vault.js';
import type { KeyVault } from './ports.js';

export const putKeyVault = (vault: KeyVault, userId: string, key: WrappedKey): Promise<boolean> =>
  vault.save(userId, key);
