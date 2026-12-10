import { AppError, problemResponses, requireUser, type ZodApp } from '@serenite/service-kit';
import { z } from 'zod';
import { cancelOccurrence } from '../application/cancel-occurrence.js';
import { editSchedule } from '../application/edit-schedule.js';
import { listOccurrences } from '../application/list-occurrences.js';
import { mintJoinToken } from '../application/mint-join-token.js';
import { moveOccurrence } from '../application/move-occurrence.js';
import type { JoinTokenDeps, OccurrenceCursor } from '../application/ports.js';
import { actorOf } from './actor.js';
import { asProblem } from './problems.js';
import {
  groupView,
  idParams,
  joinTokenResponse,
  moveBody,
  occurrenceIdParams,
  occurrenceView,
  occurrencesQuery,
  occurrencesResponse,
  scheduleBody,
} from './schemas.js';

const security = [{ bearer: [] }];

const encode = (c: OccurrenceCursor): string =>
  Buffer.from(JSON.stringify([c.startsAt.toISOString(), c.id])).toString('base64url');
const cursorShape = z.tuple([z.iso.datetime(), z.uuid()]);
const decode = (cursor: string): OccurrenceCursor => {
  try {
    const [at, id] = cursorShape.parse(JSON.parse(Buffer.from(cursor, 'base64url').toString()));
    return { startsAt: new Date(at), id };
  } catch {
    throw new AppError('request.bad_cursor', 400);
  }
};

export function registerOccurrenceRoutes(app: ZodApp, deps: JoinTokenDeps): void {
  void app.register((r: ZodApp, _opts, done) => {
    r.addHook('preHandler', requireUser());
    r.put(
      '/v1/groups/:id/schedule',
      {
        schema: {
          security,
          params: idParams,
          body: scheduleBody,
          response: { 200: groupView, ...problemResponses(400, 401, 403, 404, 409, 422) },
        },
      },
      (req) =>
        editSchedule(
          deps,
          actorOf(req),
          req.params.id,
          req.body.schedule,
          req.body.from,
          req.id,
        ).catch(asProblem),
    );
    r.patch(
      '/v1/groups/occurrences/:id',
      {
        schema: {
          security,
          params: occurrenceIdParams,
          body: moveBody,
          response: { 200: occurrenceView, ...problemResponses(400, 401, 403, 404, 409) },
        },
      },
      (req) => moveOccurrence(deps, actorOf(req), req.params.id, req.body, req.id).catch(asProblem),
    );
    r.post(
      '/v1/groups/occurrences/:id/cancel',
      {
        schema: {
          security,
          params: occurrenceIdParams,
          response: { 200: occurrenceView, ...problemResponses(400, 401, 403, 404, 409) },
        },
      },
      (req) => cancelOccurrence(deps, actorOf(req), req.params.id, req.id).catch(asProblem),
    );
    r.get(
      '/v1/groups/:id/occurrences',
      {
        schema: {
          security,
          params: idParams,
          querystring: occurrencesQuery,
          response: { 200: occurrencesResponse, ...problemResponses(400, 401, 403, 404) },
        },
      },
      async (req) => {
        const { limit, cursor } = req.query;
        const page = await listOccurrences(deps, actorOf(req), req.params.id, {
          limit,
          cursor: cursor ? decode(cursor) : undefined,
        }).catch(asProblem);
        return {
          items: page.items,
          nextCursor: page.next && encode(page.next),
        };
      },
    );
    r.post(
      '/v1/groups/occurrences/:id/join-token',
      {
        schema: {
          security,
          params: occurrenceIdParams,
          response: { 201: joinTokenResponse, ...problemResponses(400, 401, 403, 404, 409, 503) },
        },
      },
      async (req, reply) =>
        reply
          .status(201)
          .send(await mintJoinToken(deps, actorOf(req), req.params.id).catch(asProblem)),
    );
    done();
  });
}
