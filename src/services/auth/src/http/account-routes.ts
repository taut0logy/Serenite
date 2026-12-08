import { AppError, type ZodApp } from '@serenite/service-kit';
import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Clock, ReauthState } from '../application/ports.js';
import { reauthenticated } from '../domain/account.js';
import { relay, type Forward } from './auth-routes.js';

const TWO_FACTOR_SETTINGS = ['enable', 'disable', 'get-totp-uri', 'generate-backup-codes'];

export function registerReauthGuards(
  app: ZodApp,
  forward: Forward,
  reauthState: ReauthState,
  clock: Clock,
): void {
  const guard = async (req: FastifyRequest<{ Body: { password?: string | undefined } }>) => {
    const state = await reauthState(fromNodeHeaders(req.headers));
    if (!state) throw new AppError('auth.unauthorized', 401);
    if (!reauthenticated(state, req.body.password, clock())) {
      throw new AppError('auth.reauthentication_required', 403);
    }
    if (!state.hasPassword) req.body = { ...req.body, password: undefined };
  };

  app.post(
    '/v1/auth/delete-user',
    { schema: { body: z.object({ password: z.string().min(1).optional() }) } },
    async (req, reply) => {
      await guard(req);
      return relay(await forward(req, reply), reply);
    },
  );

  for (const action of TWO_FACTOR_SETTINGS) {
    app.post(
      `/v1/auth/two-factor/${action}`,
      { schema: { body: z.looseObject({ password: z.string().min(1).optional() }) } },
      async (req, reply) => {
        await guard(req);
        return relay(await forward(req, reply), reply);
      },
    );
  }
}
