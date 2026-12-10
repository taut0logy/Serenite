import { type NotificationKind, type NotificationRef } from '@serenite/contracts';
import { KIND_SPEC } from '../domain/kinds.js';
import { planChannels, type ChannelPrefs } from '../domain/preferences.js';
import type { ChannelPlan, InboxRow, InboxStore, TargetDirectory } from './ports.js';

export interface NotifyDeps {
  inbox: InboxStore;
  targets: TargetDirectory;
}

export interface NotifyInput {
  kind: NotificationKind;
  userIds: string[];
  ref: NotificationRef;
  dedupeKey: (userId: string) => string;
  channels?: (planned: ChannelPrefs) => ChannelPrefs;
}

export async function createNotifications(
  { inbox, targets }: NotifyDeps,
  { kind, userIds, ref, dedupeKey, channels: adjust }: NotifyInput,
  now: Date,
): Promise<number> {
  const known = await targets.load([...new Set(userIds)]);
  const rows: InboxRow[] = [];
  const plans = new Map<string, ChannelPlan>();
  for (const [userId, target] of known) {
    if (target.suspended && !KIND_SPEC[kind].staff) continue;
    const planned = planChannels(kind, target.prefs, now);
    const channels = adjust ? adjust(planned) : planned;
    rows.push({ userId, kind, ref, dedupeKey: dedupeKey(userId), createdAt: now });
    plans.set(userId, {
      email: channels.email && target.hasEmail,
      pushDevices: channels.push ? target.deviceIds : [],
    });
  }
  const created = await inbox.create(rows, (row) => plans.get(row.userId)!);
  return created.length;
}
