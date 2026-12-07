import { problemResponses, requireUser, AppError, type ZodApp } from '@serenite/service-kit';
import { z } from 'zod';
import { registerDevice, listDevices, removeDevice } from '../application/devices.js';
import { listInbox, unreadSummary } from '../application/list-inbox.js';
import { markRead } from '../application/mark-read.js';
import {
  getPreferences,
  seedPreferenceDefaults,
  updatePreferences,
} from '../application/preferences.js';
import type { DeviceStore, InboxReader, PreferenceStore } from '../application/ports.js';
import type { Preferences } from '../domain/preferences.js';
import { asProblem } from './problems.js';
import {
  deviceBody,
  defaultsBody,
  deviceView,
  idParams,
  item,
  listQuery,
  preferencesBody,
  preferencesView,
  preferencesWithStaff,
  readBody,
} from './schemas.js';

export interface NotificationDeps {
  inbox: InboxReader;
  preferences: PreferenceStore;
  devices: DeviceStore;
  allowHosts: string[];
  vapidPublicKey: string | null;
}

const security = [{ bearer: [] }];
const isStaff = (roles: string[]): boolean =>
  roles.includes('responder') || roles.includes('admin');

const view = (p: Preferences, staff: boolean) => {
  const { staff: staffPrefs, ...rest } = p.categories;
  return { ...p, categories: staff ? { ...rest, staff: staffPrefs } : rest };
};

export function registerNotificationRoutes(app: ZodApp, deps: NotificationDeps): void {
  void app.register((r: ZodApp, _opts, done) => {
    r.addHook('preHandler', requireUser());
    r.get(
      '/v1/notifications',
      {
        schema: {
          security,
          querystring: listQuery,
          response: {
            200: z.object({ items: z.array(item), nextCursor: z.string().nullable() }),
            ...problemResponses(400, 401),
          },
        },
      },
      async (req) => {
        const { items, next } = await listInbox(
          deps.inbox,
          req.user!.userId,
          req.query.limit,
          req.query.cursor,
        );
        return {
          items: items.map((i) => ({
            ...i,
            createdAt: i.createdAt.toISOString(),
            readAt: i.readAt?.toISOString() ?? null,
          })),
          nextCursor: next,
        };
      },
    );
    r.get(
      '/v1/notifications/summary',
      {
        schema: {
          security,
          response: { 200: z.object({ unread: z.number().int() }), ...problemResponses(401) },
        },
      },
      async (req) => ({ unread: await unreadSummary(deps.inbox, req.user!.userId) }),
    );
    r.post(
      '/v1/notifications/read',
      {
        schema: {
          security,
          body: readBody,
          response: { 204: z.null(), ...problemResponses(400, 401) },
        },
      },
      async (req, reply) => {
        await markRead(deps.inbox, req.user!.userId, 'all' in req.body ? 'all' : req.body.ids);
        return reply.status(204).send(null);
      },
    );
    r.get(
      '/v1/notifications/preferences',
      {
        schema: { security, response: { 200: preferencesWithStaff, ...problemResponses(401) } },
      },
      async (req) => {
        const staff = isStaff(req.user!.roles);
        return { ...view(await getPreferences(deps.preferences, req.user!.userId), staff), staff };
      },
    );
    r.put(
      '/v1/notifications/preferences',
      {
        schema: {
          security,
          body: preferencesBody,
          response: { 200: preferencesView, ...problemResponses(400, 401, 409, 422) },
        },
      },
      async (req) => {
        const staff = isStaff(req.user!.roles);
        const saved = await updatePreferences(
          deps.preferences,
          req.user!.userId,
          staff,
          req.body,
        ).catch(asProblem);
        return view(saved, staff);
      },
    );
    r.put(
      '/v1/notifications/preferences/defaults',
      {
        schema: {
          security,
          body: defaultsBody,
          response: { 204: z.null(), ...problemResponses(400, 401, 422) },
        },
      },
      async (req, reply) => {
        await seedPreferenceDefaults(deps.preferences, req.user!.userId, req.body).catch(asProblem);
        return reply.status(204).send(null);
      },
    );
    r.get(
      '/v1/notifications/push-key',
      {
        schema: {
          security,
          response: { 200: z.object({ publicKey: z.string() }), ...problemResponses(401, 503) },
        },
      },
      () => {
        if (!deps.vapidPublicKey) throw new AppError('notify.push_unavailable', 503);
        return { publicKey: deps.vapidPublicKey };
      },
    );
    r.get(
      '/v1/notifications/devices',
      {
        schema: {
          security,
          response: { 200: z.object({ items: z.array(deviceView) }), ...problemResponses(401) },
        },
      },
      async (req) => ({
        items: (await listDevices(deps.devices, req.user!.userId)).map((d) => ({
          ...d,
          createdAt: d.createdAt.toISOString(),
          lastSuccessAt: d.lastSuccessAt?.toISOString() ?? null,
        })),
      }),
    );
    r.post(
      '/v1/notifications/devices',
      {
        schema: {
          security,
          body: deviceBody,
          response: { 201: z.object({ id: z.uuid() }), ...problemResponses(400, 401, 422) },
        },
      },
      async (req, reply) => {
        const { endpoint, keys } = req.body;
        const id = await registerDevice(deps, req.user!.userId, { endpoint, ...keys }).catch(
          asProblem,
        );
        return reply.status(201).send({ id });
      },
    );
    r.delete(
      '/v1/notifications/devices/:id',
      {
        schema: {
          security,
          params: idParams,
          response: { 204: z.null(), ...problemResponses(400, 401, 404) },
        },
      },
      async (req, reply) => {
        await removeDevice(deps.devices, req.user!.userId, req.params.id).catch(asProblem);
        return reply.status(204).send(null);
      },
    );
    done();
  });
}
