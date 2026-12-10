import { notificationPath } from '@serenite/contracts';
import {
  localePath,
  renderAnnouncementEmail,
  renderNotificationEmail,
  renderPush,
} from '../domain/copy.js';
import { KIND_SPEC } from '../domain/kinds.js';
import {
  MailError,
  type DeliveryLog,
  type DeliveryResult,
  type MailSender,
  type PushDevice,
  type PushSender,
  type Signals,
  type TaskStore,
  type TaskTx,
  type DueTask,
  type TaskUpdate,
} from './ports.js';

export const BACKOFF_MS = [30_000, 120_000, 600_000, 3_600_000];
const EMAIL_LIMIT = 5;
const EMAIL_WINDOW_MINUTES = 60;

export interface DispatchDeps {
  tasks: TaskStore;
  mail: MailSender;
  push: PushSender | null;
  origin: string;
  signals: Signals;
}

export const retry = (task: { attempts: number }, now: Date, code: string): TaskUpdate => {
  const delay = BACKOFF_MS[task.attempts];
  return delay === undefined
    ? { status: 'failed', errorCode: code }
    : {
        status: 'pending',
        attempts: task.attempts + 1,
        nextAt: new Date(now.getTime() + delay),
        errorCode: code,
      };
};

const quiesced = (task: DueTask, target: { suspended: boolean }): boolean =>
  target.suspended && !KIND_SPEC[task.kind].staff;

async function sendEmail(
  deps: DispatchDeps,
  task: DueTask,
  tx: TaskTx,
  now: Date,
): Promise<TaskUpdate> {
  const target = await tx.target(task.userId);
  const to = target?.email.toLowerCase();
  if (target && quiesced(task, target)) return { status: 'failed', errorCode: 'suspended' };
  if (!target || !to) return { status: 'failed', errorCode: 'no_email' };
  const base = { eventId: task.id, template: task.kind, to };
  const log: DeliveryLog = tx.deliveries;
  if (await log.isSuppressed(to)) {
    await log.record({ ...base, status: 'suppressed' });
    return { status: 'failed', errorCode: 'suppressed' };
  }
  if (
    !KIND_SPEC[task.kind].staff &&
    (await log.sentWithin(to, EMAIL_WINDOW_MINUTES)) >= EMAIL_LIMIT
  ) {
    await log.record({ ...base, status: 'throttled' });
    return { status: 'failed', errorCode: 'throttled' };
  }
  const link = new URL(
    localePath(target.locale, notificationPath(task.kind, task.ref)),
    deps.origin,
  ).href;
  const announcement =
    task.kind === 'announcement' && task.ref.announcementId
      ? await tx.announcement(task.ref.announcementId)
      : null;
  if (task.kind === 'announcement' && !announcement) {
    return { status: 'failed', errorCode: 'invalid_task' };
  }
  try {
    const { messageId } = await deps.mail.send({
      to: target.email,
      ...(announcement
        ? renderAnnouncementEmail(announcement, target.locale, link, target.name)
        : renderNotificationEmail(task.kind, target.locale, link, target.name)),
    });
    await log.record({ ...base, status: 'sent', messageId });
    return { status: 'sent' };
  } catch (err) {
    if (!(err instanceof MailError && err.permanent)) return retry(task, now, 'mail_error');
    await log.record({ ...base, status: 'failed', error: err.detail ?? err.message });
    await log.suppress(to, err.message);
    return { status: 'failed', errorCode: 'mail_rejected' };
  }
}

async function sendPush(
  deps: DispatchDeps,
  task: DueTask,
  tx: TaskTx,
  now: Date,
): Promise<TaskUpdate> {
  const device: PushDevice | null = task.deviceId ? await tx.device(task.deviceId) : null;
  if (!device || !deps.push)
    return { status: 'failed', errorCode: device ? 'push_disabled' : 'no_device' };
  const target = await tx.target(task.userId);
  if (target && quiesced(task, target)) return { status: 'failed', errorCode: 'suspended' };
  const spec = KIND_SPEC[task.kind];
  const payload = JSON.stringify(
    renderPush(task.kind, target?.locale ?? 'en', notificationPath(task.kind, task.ref)),
  );
  const result = await deps.push.send(device, payload, {
    ttlSec: Math.floor(spec.lifetimeMs / 1000),
    urgency: spec.urgency,
    ...(spec.staff ? {} : { topic: task.kind }),
  });
  switch (result) {
    case 'sent':
      await tx.touchDevice(device.id, now);
      return { status: 'sent' };
    case 'gone':
      await tx.removeDevice(device.id);
      return { status: 'failed', errorCode: 'gone' };
    case 'retry':
      return retry(task, now, 'push_retry');
    case 'failed':
      return { status: 'failed', errorCode: 'push_failed' };
  }
}

const SKIPPED = new Set([
  'suspended',
  'no_email',
  'suppressed',
  'throttled',
  'push_disabled',
  'no_device',
]);

const resultOf = (u: TaskUpdate): DeliveryResult => {
  if (u.status === 'pending') return 'retry';
  if (u.status !== 'failed') return u.status;
  if (u.errorCode === 'gone') return 'gone';
  return SKIPPED.has(u.errorCode) ? 'skipped' : 'failed';
};

export function dispatch(deps: DispatchDeps, now: Date): Promise<boolean> {
  return deps.tasks.claimDue(now, async (task, tx) => {
    const expired = now.getTime() - task.createdAt.getTime() > KIND_SPEC[task.kind].lifetimeMs;
    const update: TaskUpdate = expired
      ? { status: 'expired' }
      : await (task.channel === 'email' ? sendEmail : sendPush)(deps, task, tx, now);
    deps.signals.delivery(task.channel, resultOf(update));
    return update;
  });
}
