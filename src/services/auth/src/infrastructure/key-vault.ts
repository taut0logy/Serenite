import type { KeyVault } from '../application/ports.js';
import type { Db } from './prisma.js';

export const createKeyVault = (db: Db): KeyVault => ({
  find: (userId) =>
    db.wrappedKey.findUnique({
      where: { userId },
      select: { version: true, passphraseWrapped: true, recoveryWrapped: true, salt: true },
    }),
  save: async (userId, key) =>
    (await db.$executeRaw`
      insert into wrapped_key (user_id, version, passphrase_wrapped, recovery_wrapped, salt, updated_at)
      values (${userId}, ${key.version}, ${key.passphraseWrapped}, ${key.recoveryWrapped}, ${key.salt}, now())
      on conflict (user_id) do update set
        version = excluded.version,
        passphrase_wrapped = excluded.passphrase_wrapped,
        recovery_wrapped = excluded.recovery_wrapped,
        salt = excluded.salt,
        updated_at = now()
      where wrapped_key.version <= excluded.version`) === 1,
});
