import { problemResponses, requireRole, requireUser, type ZodApp } from '@serenite/service-kit';
import { z } from 'zod';
import { claimThread } from '../application/claim-thread.js';
import { closeThread } from '../application/close-thread.js';
import { getMyThread } from '../application/get-my-thread.js';
import { getThread } from '../application/get-thread.js';
import { listThreads } from '../application/list-threads.js';
import { postMessage } from '../application/post-message.js';
import type { SupportDeps } from '../application/ports.js';
import { asProblem } from './problems.js';
import { idParams } from './schemas.js';

const security = [{ bearer: [] }];
const staff = requireRole('responder', 'admin');
const poll = z.object({ after: z.uuid().optional() });

const threadView = z.object({
  id: z.uuid(),
  status: z.enum(['open', 'claimed', 'closed']),
  openedAt: z.iso.datetime(),
  claimedAt: z.iso.datetime().nullable(),
  closedAt: z.iso.datetime().nullable(),
  memberName: z.string(),
  responderName: z.string().nullable(),
  lastResponderMessageAt: z.iso.datetime().nullable(),
  messages: z.array(
    z.object({
      id: z.uuid(),
      text: z.string(),
      sentAt: z.iso.datetime(),
      from: z.enum(['member', 'responder', 'former']),
      mine: z.boolean(),
    }),
  ),
});

const queueItem = z.object({
  id: z.uuid(),
  status: z.enum(['open', 'claimed']),
  openedAt: z.iso.datetime(),
  claimedAt: z.iso.datetime().nullable(),
  memberName: z.string(),
  responderName: z.string().nullable(),
  messageCount: z.number().int(),
  lastMessageAt: z.iso.datetime().nullable(),
});

const messageBody = z.strictObject({ text: z.string().trim().min(1).max(2000) });

export function registerSupportRoutes(app: ZodApp, deps: SupportDeps): void {
  void app.register((r: ZodApp, _opts, done) => {
    r.addHook('preHandler', requireUser());
    r.get(
      '/v1/groups/support/me',
      {
        schema: {
          security,
          querystring: poll,
          response: { 200: z.object({ thread: threadView.nullable() }), ...problemResponses(401) },
        },
      },
      async (req) => ({ thread: await getMyThread(deps, req.user!, req.query.after) }),
    );
    r.get(
      '/v1/groups/support/threads',
      {
        preHandler: staff,
        schema: {
          security,
          response: { 200: z.object({ items: z.array(queueItem) }), ...problemResponses(401, 403) },
        },
      },
      async () => ({ items: await listThreads(deps) }),
    );
    r.get(
      '/v1/groups/support/threads/:id',
      {
        schema: {
          security,
          params: idParams,
          querystring: poll,
          response: { 200: threadView, ...problemResponses(400, 401, 404) },
        },
      },
      (req) => getThread(deps, req.user!, req.params.id, req.query.after).catch(asProblem),
    );
    r.post(
      '/v1/groups/support/threads/:id/claim',
      {
        preHandler: staff,
        schema: {
          security,
          params: idParams,
          response: { 200: threadView, ...problemResponses(400, 401, 403, 404, 409) },
        },
      },
      (req) => claimThread(deps, req.user!, req.params.id).catch(asProblem),
    );
    r.post(
      '/v1/groups/support/threads/:id/close',
      {
        preHandler: staff,
        schema: {
          security,
          params: idParams,
          response: { 200: threadView, ...problemResponses(400, 401, 403, 404) },
        },
      },
      (req) => closeThread(deps, req.user!, req.params.id).catch(asProblem),
    );
    r.post(
      '/v1/groups/support/threads/:id/messages',
      {
        config: { idempotent: true },
        schema: {
          security,
          params: idParams,
          body: messageBody,
          response: {
            201: z.object({ id: z.uuid(), sentAt: z.iso.datetime() }),
            ...problemResponses(400, 401, 403, 404, 409, 429),
          },
        },
      },
      async (req, reply) =>
        reply
          .status(201)
          .send(await postMessage(deps, req.user!, req.params.id, req.body.text).catch(asProblem)),
    );
    done();
  });
}
