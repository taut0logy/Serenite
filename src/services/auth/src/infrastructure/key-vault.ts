import type { KeyVault, SessionStart } from '../application/ports.js';
import type { Db } from './prisma.js';

export const createKeyVault = (db: Db): KeyVault => ({
  find: async (userId) => {
    const row = await db.wrappedKey.findUnique({ where: { userId } });
    if (!row) return null;
    const { version, managedKey, managedKeyId, passphraseWrapped, recoveryWrapped, salt } = row;
    // The table's check constraint guarantees the fields of the row's mode are set.
    return row.mode === 'managed'
      ? { mode: 'managed', version, keyId: managedKeyId!, sealed: managedKey! }
      : {
          mode: 'passphrase',
          version,
          passphraseWrapped: passphraseWrapped!,
          recoveryWrapped: recoveryWrapped!,
          salt: salt!,
        };
  },
  save: async (userId, key, allowModeChange) => {
    const p = key.mode === 'passphrase' ? key : null;
    const m = key.mode === 'managed' ? key : null;
    return (
      (await db.$executeRaw`
        insert into wrapped_key (user_id, version, mode, passphrase_wrapped, recovery_wrapped, salt,
          managed_key, managed_key_id, updated_at)
        values (${userId}, ${key.version}, ${key.mode}::key_mode, ${p?.passphraseWrapped ?? null},
          ${p?.recoveryWrapped ?? null}, ${p?.salt ?? null}, ${m?.sealed ?? null}, ${m?.keyId ?? null}, now())
        on conflict (user_id) do update set
          version = excluded.version,
          mode = excluded.mode,
          passphrase_wrapped = excluded.passphrase_wrapped,
          recovery_wrapped = excluded.recovery_wrapped,
          salt = excluded.salt,
          managed_key = excluded.managed_key,
          managed_key_id = excluded.managed_key_id,
          updated_at = now()
        where wrapped_key.version <= excluded.version
          and (wrapped_key.mode = excluded.mode or ${allowModeChange})`) === 1
    );
  },
});

export const createSessionStart =
  (db: Db): SessionStart =>
  async (sessionId) =>
    (await db.session.findUnique({ where: { id: sessionId }, select: { createdAt: true } }))
      ?.createdAt ?? null;
