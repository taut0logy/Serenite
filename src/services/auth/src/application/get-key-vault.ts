import type { WrappedKey } from '../domain/key-vault.js';
import type { KeyVault } from './ports.js';

export const getKeyVault = (vault: KeyVault, userId: string): Promise<WrappedKey | null> =>
  vault.find(userId);
