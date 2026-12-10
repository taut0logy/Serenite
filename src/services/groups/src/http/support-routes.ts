import { AppError, problemResponses, requireUser, type ZodApp } from '@serenite/service-kit';
import { z } from 'zod';
import { claimThread } from '../application/claim-thread.js';
import { closeThread } from '../application/close-thread.js';
import { getMyThread } from '../application/get-my-thread.js';
import { getThread } from '../application/get-thread.js';
import { listThreads } from '../application/list-threads.js';
import { releaseThread } from '../application/release-thread.js';
import { postMessage } from '../application/post-message.js';
import { GroupError, type QueueCursor, type SupportDeps } from '../application/ports.js';
import { asProblem } from './problems.js';
import { actorOf } from './actor.js';
import { staffOnly } from './admin-guards.js';
import { idParams } from './schemas.js';

const security = [{ bearer: [] }];
const staff = staffOnly;
const poll = z.object({ after: z.uuid().optional() });

const threadView = z.object({
  id: z.uuid(),
  status: z.enum(['open', 'claimed', 'closed']),
  openedAt: z.iso.datetime(),
  reason: z.enum(['assessment', 'companion']),
  level: z.number().int().min(1).max(3).nullable(),
  claimedAt: z.iso.datetime().nullable(),
  closedAt: z.iso.datetime().nullable(),
  memberName: z.string(),
  responderName: z.string().nullable(),
  lastResponderMessageAt: z.iso.datetime().nullable(),
  heldByMe: z.boolean(),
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
  reason: z.enum(['assessment', 'companion']),
  level: z.number().int().min(1).max(3).nullable(),
  claimedAt: z.iso.datetime().nullable(),
  memberName: z.string(),
  responderName: z.string().nullable(),
  messageCount: z.number().int(),
  lastMessageAt: z.iso.datetime().nullable(),
});

const messageBody = z.strictObject({
  text: z
    .string()
    .trim()
    .min(1)
    .max(2000)
    .refine((s) => !s.includes('\u0000')),
});

const queueQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().max(300).optional(),
});

const encode = (c: QueueCursor): string =>
  Buffer.from(JSON.stringify([c.status, c.openedAt.toISOString(), c.id])).toString('base64url');
const cursorShape = z.tuple([z.enum(['open', 'claimed']), z.iso.datetime(), z.uuid()]);
const decode = (cursor: string): QueueCursor => {
  try {
    const [status, at, id] = cursorShape.parse(
      JSON.parse(Buffer.from(cursor, 'base64url').toString()),
    );
    return { status, openedAt: new Date(at), id };
  } catch {
    throw new AppError('request.bad_cursor', 400);
  }
};

export function registerSupportRoutes(app: ZodApp, deps: SupportDeps): void {
  void app.register((r: ZodApp, _opts, done) => {
    r.addHook('preHandler', requireUser());
    r.get(
      '/v1/groups/support/me',
      {
        schema: {
          security,
          querystring: poll,
          response: {
            200: z.object({ thread: threadView.nullable() }),
            ...problemResponses(400, 401),
          },
        },
      },
      async (req) => ({ thread: await getMyThread(deps, actorOf(req), req.query.after) }),
    );
    r.get(
      '/v1/groups/support/threads',
      {
        preHandler: staff,
        schema: {
          security,
          querystring: queueQuery,
          response: {
            200: z.object({ items: z.array(queueItem), nextCursor: z.string().nullable() }),
            ...problemResponses(400, 401, 403),
          },
        },
      },
      async (req) => {
        const { items, next } = await listThreads(
          deps,
          req.query.limit,
          req.query.cursor ? decode(req.query.cursor) : undefined,
        );
        return { items, nextCursor: next && encode(next) };
      },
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
      (req) => getThread(deps, actorOf(req), req.params.id, req.query.after).catch(asProblem),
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
      (req) => claimThread(deps, actorOf(req), req.params.id, req.id).catch(asProblem),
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
      (req) => closeThread(deps, actorOf(req), req.params.id, req.id).catch(asProblem),
    );
    r.post(
      '/v1/groups/support/threads/:id/release',
      {
        preHandler: staff,
        schema: {
          security,
          params: idParams,
          response: { 200: threadView, ...problemResponses(400, 401, 403, 404, 409) },
        },
      },
      (req) => releaseThread(deps, actorOf(req), req.params.id, req.id).catch(asProblem),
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
      async (req, reply) => {
        const sent = await postMessage(deps, actorOf(req), req.params.id, req.body.text).catch(
          (err: unknown) => {
            if (err instanceof GroupError && err.code === 'support.rate_limited') {
              void reply.header('retry-after', '60');
            }
            return asProblem(err);
          },
        );
        return reply.status(201).send(sent);
      },
    );
    done();
  });
}
