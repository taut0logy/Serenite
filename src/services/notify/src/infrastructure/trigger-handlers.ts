import type {
  MembershipJoined,
  MembershipLeft,
  SupportClaimed,
  SupportOpened,
} from '@serenite/contracts';
import {
  MeetingStarted,
  ReminderDue,
  RematchProposed,
  SupportMessage,
  type EventEnvelope,
} from '@serenite/contracts';
import type { Signals } from '../application/ports.js';
import { onMeetingStarted } from '../application/on-meeting-started.js';
import { onRematchProposed } from '../application/on-rematch.js';
import { onStaffMembershipChange } from '../application/on-staff-membership.js';
import { onReminderDue, type TriggerDeps } from '../application/on-reminder-due.js';
import {
  onSupportClaimed,
  onSupportMessage,
  onSupportOpened,
  type SupportLog,
} from '../application/on-support-event.js';
import { consumerRow, type ConsumerRow } from './consumers.js';
import { createInboxStore, createTargetDirectory } from './prisma-inbox-store.js';
import { createProjectionStore } from './prisma-projection-store.js';
import { projectionHandlers } from './projection-handlers.js';
import type { Tx } from './prisma.js';

// Opened and claimed share a durable with their projection: project first, then notify.
const after = <T>(
  rows: ConsumerRow[],
  durable: string,
  extra: (e: EventEnvelope<T>, tx: Tx) => Promise<void>,
): ConsumerRow[] =>
  rows.map((row) =>
    row.policyDurable === durable
      ? {
          ...row,
          handle: async (e, tx) => {
            await row.handle(e, tx);
            await extra(e, tx);
          },
        }
      : row,
  );

export function notifyHandlers(opts: {
  clock?: () => Date;
  log: SupportLog;
  signals: Signals;
}): ConsumerRow[] {
  const clock = opts.clock ?? (() => new Date());
  const deps = (tx: Tx): TriggerDeps => ({
    store: createProjectionStore(tx),
    inbox: createInboxStore(tx),
    targets: createTargetDirectory(tx),
  });
  const rows = after(
    after(
      after(
        after(
          projectionHandlers(),
          'notify-member-joined',
          (e: EventEnvelope<typeof MembershipJoined.data._output>, tx) =>
            onStaffMembershipChange(
              deps(tx),
              'moved_by_staff',
              e.data,
              e.aggregateVersion,
              clock(),
            ),
        ),
        'notify-member-left',
        (e: EventEnvelope<typeof MembershipLeft.data._output>, tx) =>
          onStaffMembershipChange(
            deps(tx),
            'removed_by_staff',
            e.data,
            e.aggregateVersion,
            clock(),
          ),
      ),
      'notify-support-opened',
      (e: EventEnvelope<typeof SupportOpened.data._output>, tx) =>
        onSupportOpened(
          { ...deps(tx), log: opts.log, signals: opts.signals },
          e.data,
          e.aggregateVersion,
          clock(),
        ),
    ),
    'notify-support-claimed',
    (e: EventEnvelope<typeof SupportClaimed.data._output>, tx) =>
      onSupportClaimed(deps(tx), e.data, e.aggregateVersion, clock()),
  );
  return [
    ...rows,
    consumerRow('notify-reminder-due', ReminderDue, (e, tx) =>
      onReminderDue(deps(tx), e.data, clock()),
    ),
    consumerRow('notify-meeting-started', MeetingStarted, (e, tx) =>
      onMeetingStarted(deps(tx), e.data, clock()),
    ),
    consumerRow('notify-support-message', SupportMessage, (e, tx) =>
      onSupportMessage(deps(tx), e.data, clock()),
    ),
    consumerRow('notify-rematch-proposed', RematchProposed, (e, tx) =>
      onRematchProposed(deps(tx), e.data, clock()),
    ),
  ];
}
