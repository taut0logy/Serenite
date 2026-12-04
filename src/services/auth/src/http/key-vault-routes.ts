import { AppError, requireUser, type ZodApp } from '@serenite/service-kit';
import { z } from 'zod';
import { getKeyVault } from '../application/get-key-vault.js';
import type { KeyVault } from '../application/ports.js';
import { putKeyVault } from '../application/put-key-vault.js';
import { wrappedKeySchema } from '../domain/key-vault.js';

export function registerKeyVaultRoutes(app: ZodApp, vault: KeyVault): void {
  void app.register((r: ZodApp, _opts, done) => {
    r.addHook('preHandler', requireUser());
    r.get(
      '/v1/auth/keys',
      { schema: { response: { 200: wrappedKeySchema } } },
      async (req, reply) => {
        const key = await getKeyVault(vault, req.user!.userId);
        if (!key) throw new AppError('auth.key_vault_not_found', 404);
        return reply.header('cache-control', 'no-store').send(key);
      },
    );
    r.put(
      '/v1/auth/keys',
      { schema: { body: wrappedKeySchema, response: { 204: z.null() } } },
      async (req, reply) => {
        if (!(await putKeyVault(vault, req.user!.userId, req.body))) {
          throw new AppError('auth.key_vault_version_conflict', 409);
        }
        return reply.status(204).send(null);
      },
    );
    done();
  });
}
