import { AppError, requireUser, type ZodApp } from '@serenite/service-kit';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { getKeyVault } from '../application/get-key-vault.js';
import {
  UnknownKeyIdError,
  type Clock,
  type KeySealer,
  type KeyVault,
  type SessionStart,
} from '../application/ports.js';
import { putKeyVault } from '../application/put-key-vault.js';
import {
  keyVaultSchema,
  managedKeySchema,
  wrappedKeySchema,
  type KeyVaultView,
} from '../domain/key-vault.js';

export interface KeyVaultDeps {
  vault: KeyVault;
  sealer: KeySealer;
  sessionStart: SessionStart;
  clock: Clock;
}

export function registerKeyVaultRoutes(app: ZodApp, deps: KeyVaultDeps): void {
  const save = async (req: FastifyRequest, reply: FastifyReply, input: KeyVaultView) => {
    const result = await putKeyVault(deps, req.user!, input);
    if (!result.saved) {
      throw result.reason === 'version_conflict'
        ? new AppError('auth.key_vault_version_conflict', 409)
        : new AppError('auth.reauthentication_required', 403);
    }
    if (result.from && result.from !== input.mode) {
      req.log.info(
        { userId: req.user!.userId, from: result.from, to: input.mode },
        'key vault mode changed',
      );
    }
    return reply.status(204).send(null);
  };

  void app.register((r: ZodApp, _opts, done) => {
    r.addHook('preHandler', requireUser());
    r.get(
      '/v1/auth/keys',
      { schema: { response: { 200: keyVaultSchema } } },
      async (req, reply) => {
        const key = await getKeyVault(deps, req.user!.userId).catch((err: unknown) => {
          if (err instanceof UnknownKeyIdError) {
            throw new AppError('auth.key_vault_unavailable', 500);
          }
          throw err;
        });
        if (!key) throw new AppError('auth.key_vault_not_found', 404);
        return reply.header('cache-control', 'no-store').send(key);
      },
    );
    r.put(
      '/v1/auth/keys',
      { schema: { body: wrappedKeySchema, response: { 204: z.null() } } },
      (req, reply) => save(req, reply, { mode: 'passphrase', ...req.body }),
    );
    r.put(
      '/v1/auth/keys/managed',
      { schema: { body: managedKeySchema, response: { 204: z.null() } } },
      (req, reply) => save(req, reply, { mode: 'managed', ...req.body }),
    );
    done();
  });
}
