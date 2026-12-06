import type { JetStreamClient } from '@nats-io/jetstream';
import {
  AttendanceRecorded,
  MeetingEnded,
  MeetingStarted,
  SERVICE_POLICY,
  type EventDef,
  type EventEnvelope,
} from '@serenite/contracts';
import { startConsumer } from '@serenite/service-kit';
import type pino from 'pino';
import { projectAttendance } from '../application/project-attendance.js';
import { projectMeetingEnded, projectMeetingStarted } from '../application/project-meeting.js';
import { createAttendanceParticipation } from './attendance-participation.js';
import type { Db, Tx } from './prisma.js';
import { createOccurrenceStore } from './prisma-occurrence-store.js';

export async function startMeetConsumers(opts: {
  js: JetStreamClient;
  db: Db;
  log: pino.Logger;
  durable?: (policyDurable: string) => string;
}) {
  const start = <T>(def: EventDef<T>, handler: (e: EventEnvelope<T>, tx: Tx) => Promise<void>) => {
    const policy = SERVICE_POLICY.groups.consume.find((c) => c.filter === def.type);
    if (!policy) throw new Error(`SERVICE_POLICY has no groups consumer for ${def.type}`);
    return startConsumer<T, Tx>({
      js: opts.js,
      db: opts.db,
      log: opts.log,
      stream: policy.stream,
      durable: opts.durable?.(policy.durable) ?? policy.durable,
      def,
      handler,
    });
  };
  const running = await Promise.all([
    start(MeetingStarted, (e, tx) =>
      projectMeetingStarted({ meetings: createOccurrenceStore(tx) }, e.data),
    ),
    start(MeetingEnded, (e, tx) =>
      projectMeetingEnded({ meetings: createOccurrenceStore(tx) }, e.data),
    ),
    start(AttendanceRecorded, (e, tx) =>
      projectAttendance({ attendance: createAttendanceParticipation(tx) }, e.data),
    ),
  ]);
  return {
    ready: async () => (await Promise.all(running.map((c) => c.ready()))).every(Boolean),
    stop: async () => void (await Promise.all(running.map((c) => c.stop()))),
  };
}
