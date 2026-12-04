import { AppError, type ZodApp } from '@serenite/service-kit';
import { fromNodeHeaders } from 'better-auth/node';
import { z } from 'zod';
import type { Clock, ReauthState } from '../application/ports.js';
import { reauthenticated } from '../domain/account.js';
import { relay, type Forward } from './auth-routes.js';

export function registerDeleteAccount(
  app: ZodApp,
  forward: Forward,
  reauthState: ReauthState,
  clock: Clock,
): void {
  app.post(
    '/v1/auth/delete-user',
    { schema: { body: z.object({ password: z.string().min(1).optional() }) } },
    async (req, reply) => {
      const state = await reauthState(fromNodeHeaders(req.headers));
      if (!state) throw new AppError('auth.unauthorized', 401);
      if (!reauthenticated(state, req.body.password, clock())) {
        throw new AppError('auth.reauthentication_required', 403);
      }
      if (!state.hasPassword) req.body = {};
      return relay(await forward(req, reply), reply);
    },
  );
}
