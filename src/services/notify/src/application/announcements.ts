import { NotifyAdminAction } from '@serenite/contracts';
import {
  bothLanguages,
  channelsOk,
  DAILY_LIMIT,
  sendTime,
  startOfUtcDay,
  type AnnouncementChannel,
  type Audience,
} from '../domain/announcement.js';
import type { Announcement, AnnouncementStore } from './announcement-ports.js';
import { createNotifications } from './create-notifications.js';
import type { AdminCtx } from './crisis-ports.js';
import { NotifyError, pending, type PendingEvent } from './ports.js';

type Loose = { en?: string | undefined; bn?: string | undefined };

export interface AnnouncementInput {
  title: Loose;
  body: Loose;
  audience: Audience;
  channels: AnnouncementChannel[];
  service: boolean;
  sendAt?: Date | undefined;
  reason: string;
}

const SYSTEM: AdminCtx & { actorRole: string } = {
  actorId: 'system',
  actorRole: 'system',
  requestId: 'announcement-loop',
};

const audit = (
  ctx: AdminCtx & { actorRole?: string },
  at: Date,
  action: string,
  targetId: string,
  reason?: string,
): PendingEvent =>
  pending(NotifyAdminAction, {
    actorId: ctx.actorId,
    actorRole: ctx.actorRole ?? 'admin',
    action,
    targetType: 'announcement',
    targetId,
    ...(reason !== undefined && { reason }),
    requestId: ctx.requestId,
    at: at.toISOString(),
  });

export const audienceCount = (store: AnnouncementStore, audience: Audience): Promise<number> =>
  store.audienceCount(audience);

export const listAnnouncements = (store: AnnouncementStore): Promise<Announcement[]> =>
  store.list(50);

export async function createAnnouncement(
  store: AnnouncementStore,
  ctx: AdminCtx,
  input: AnnouncementInput,
  now: Date,
  onError: (err: unknown) => void = () => undefined,
): Promise<Announcement> {
  const { title, body } = input;
  const at = sendTime(input.sendAt, now);
  if (!bothLanguages(title) || !bothLanguages(body) || !channelsOk(input.channels) || !at) {
    throw new NotifyError('notify.validation');
  }
  const row = await store.tx(async (tx) => {
    if ((await tx.createdSince(startOfUtcDay(now))) >= DAILY_LIMIT) {
      throw new NotifyError('notify.announcement_limit');
    }
    const made = await tx.insert({
      title,
      body,
      audience: input.audience,
      channels: input.channels,
      service: input.service,
      sendAt: at,
      createdBy: ctx.actorId,
    });
    await tx.emit([audit(ctx, now, 'announcement.created', made.id, input.reason)]);
    return made;
  });
  if (at <= now) await sendAnnouncement(store, ctx, row.id, now).catch(onError);
  return (await store.tx((tx) => tx.lock(row.id))) ?? row;
}

export const cancelAnnouncement = (
  store: AnnouncementStore,
  ctx: AdminCtx,
  id: string,
  now: Date,
): Promise<void> =>
  store.tx(async (tx) => {
    const row = await tx.lock(id);
    if (!row) throw new NotifyError('notify.not_found');
    if (row.sentAt || row.cancelledAt) throw new NotifyError('notify.announcement_state');
    await tx.cancel(id, now);
    await tx.emit([audit(ctx, now, 'announcement.cancelled', id)]);
  });

export const CHUNK = 300;

export async function sendAnnouncement(
  store: AnnouncementStore,
  ctx: AdminCtx & { actorRole?: string },
  id: string,
  now: Date,
): Promise<boolean> {
  const a = await store.claim(id, now);
  if (!a) return false;
  const email = a.channels.includes('email');
  const ids = await store.audience(a.audience);
  // Dedupe keys make a retry after a partial send skip people already delivered to.
  for (let i = 0; i < ids.length; i += CHUNK) {
    await store.tx((tx) =>
      createNotifications(
        { inbox: tx.inbox, targets: tx.targets },
        {
          kind: 'announcement',
          userIds: ids.slice(i, i + CHUNK),
          ref: { announcementId: a.id },
          dedupeKey: () => `announcement:${a.id}`,
          channels: (planned) => ({ email: email && (a.service || planned.email), push: false }),
        },
        now,
      ),
    );
  }
  return store.tx(async (tx) => {
    const row = await tx.lock(id);
    if (!row || row.sentAt || row.cancelledAt) return false;
    await tx.markSent(id, now);
    await tx.emit([audit(ctx, now, 'announcement.sent', id)]);
    return true;
  });
}

export async function sendDue(
  store: AnnouncementStore,
  now: Date,
  onError: (err: unknown) => void = () => undefined,
): Promise<number> {
  let n = 0;
  for (const id of await store.dueIds(now)) {
    try {
      if (await sendAnnouncement(store, SYSTEM, id, now)) n += 1;
    } catch (err) {
      onError(err);
    }
  }
  return n;
}
