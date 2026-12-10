import { DeliverMessage } from '@serenite/contracts';
import {
  problemResponses,
  requireService,
  type createServiceTokenVerifier,
  type ZodApp,
} from '@serenite/service-kit';
import { z } from 'zod';
import { deliverMessage } from '../application/deliver-message.js';
import type { CrisisStore } from '../application/crisis-ports.js';
import type { MailSender, SmsSender } from '../application/ports.js';
import { asProblem } from './problems.js';

export interface InternalDeps {
  mail: MailSender;
  sms: SmsSender;
  crisis?: CrisisStore;
  devOrigin?: string;
  verify: ReturnType<typeof createServiceTokenVerifier>;
}

export function registerInternalRoutes(app: ZodApp, deps: InternalDeps): void {
  app.post(
    '/internal/messages',
    {
      preHandler: requireService(deps.verify, ['assistant']),
      schema: {
        body: DeliverMessage,
        response: { 202: z.null(), ...problemResponses(401, 403, 422) },
      },
    },
    async (req, reply) => {
      await deliverMessage(req.body, { ...deps, warn: (m) => req.log.warn(m) }).catch(asProblem);
      return reply.code(202).send(null);
    },
  );
}
