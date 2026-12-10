import { z } from 'zod';
import { problemResponses, type requireFresh, type ZodApp } from '@serenite/service-kit';
import {
  audienceCount,
  cancelAnnouncement,
  createAnnouncement,
  listAnnouncements,
} from '../application/announcements.js';
import type { Announcement, AnnouncementStore } from '../application/announcement-ports.js';
import {
  announcementListView,
  announcementView,
  createBody,
  previewBody,
  previewView,
} from './announcement-schemas.js';
import { idParams } from './crisis-schemas.js';
import { asProblem } from './problems.js';

const security = [{ bearer: [] }];
const BASE = '/v1/notifications/admin/announcements';

const view = (a: Announcement) => ({
  ...a,
  sendAt: a.sendAt.toISOString(),
  sentAt: a.sentAt?.toISOString() ?? null,
  cancelledAt: a.cancelledAt?.toISOString() ?? null,
  createdAt: a.createdAt.toISOString(),
});

export function registerAnnouncementRoutes(
  r: ZodApp,
  deps: {
    announcements: AnnouncementStore;
    now: () => Date;
    fresh: ReturnType<typeof requireFresh>;
    ctx: (req: { user: { userId: string } | null; id: string }) => {
      actorId: string;
      requestId: string;
    };
  },
): void {
  const { announcements: store, now, ctx } = deps;
  r.get(
    BASE,
    {
      schema: { security, response: { 200: announcementListView, ...problemResponses(401, 403) } },
    },
    async (_req, reply) =>
      reply
        .header('cache-control', 'no-store')
        .send({ items: (await listAnnouncements(store)).map(view) }),
  );
  r.post(
    `${BASE}/preview`,
    {
      schema: {
        security,
        body: previewBody,
        response: { 200: previewView, ...problemResponses(400, 401, 403) },
      },
    },
    async (req) => ({ audienceCount: await audienceCount(store, req.body.audience) }),
  );
  r.post(
    BASE,
    {
      config: { idempotent: true },
      preHandler: (req, reply, done) =>
        (req.body as { audience?: string } | null)?.audience === 'everyone'
          ? deps.fresh.call(r, req, reply, done)
          : done(),
      schema: {
        security,
        body: createBody,
        response: { 201: announcementView, ...problemResponses(400, 401, 403, 422, 429) },
      },
    },
    async (req, reply) => {
      const { sendAt, ...rest } = req.body;
      const made = await createAnnouncement(
        store,
        ctx(req),
        { ...rest, ...(sendAt && { sendAt: new Date(sendAt) }) },
        now(),
        (err) => req.log.error({ err: (err as Error).name }, 'announcement send failed'),
      ).catch(asProblem);
      return reply.status(201).send(view(made));
    },
  );
  r.delete(
    `${BASE}/:id`,
    {
      config: { idempotent: true },
      schema: {
        security,
        params: idParams,
        response: { 204: z.null(), ...problemResponses(400, 401, 403, 404, 409) },
      },
    },
    async (req, reply) => {
      await cancelAnnouncement(store, ctx(req), req.params.id, now()).catch(asProblem);
      return reply.status(204).send(null);
    },
  );
}
