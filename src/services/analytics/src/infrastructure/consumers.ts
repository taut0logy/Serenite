import type { JetStreamClient } from '@nats-io/jetstream';
import {
  AssessmentSummary,
  AttendanceRecorded,
  DiaryEntrySaved,
  RiskFlagged,
  GroupChanged,
  MeetingEnded,
  MeetingStarted,
  MembershipJoined,
  MembershipLeft,
  OccurrenceCancelled,
  OccurrenceRescheduled,
  OccurrenceScheduled,
  RematchResolved,
  ResearchConsentChanged,
  SERVICE_POLICY,
  UserCreated,
  UserDeleted,
  type EventDef,
  type EventEnvelope,
} from '@serenite/contracts';
import { startConsumer } from '@serenite/service-kit';
import type pino from 'pino';
import { ingestAssessment } from '../application/ingest-assessment.js';
import { ingestAttendance } from '../application/ingest-attendance.js';
import { ingestConsent } from '../application/ingest-consent.js';
import { ingestCompanionRisk } from '../application/ingest-companion-risk.js';
import { ingestDiary } from '../application/ingest-diary.js';
import { ingestGroup } from '../application/ingest-group.js';
import { ingestMeetingEnded, ingestMeetingStarted } from '../application/ingest-meeting.js';
import { ingestMember } from '../application/ingest-member.js';
import { ingestJoined, ingestLeft } from '../application/ingest-membership.js';
import { ingestOccurrence } from '../application/ingest-occurrence.js';
import { ingestRematch } from '../application/ingest-rematch.js';
import type { Deps, Pseudonymize } from '../application/ports.js';
import { purgeUser } from '../application/purge-user.js';
import { createFactStore } from './prisma-fact-store.js';
import type { Db, Tx } from './prisma.js';

export async function startConsumers(opts: {
  js: JetStreamClient;
  db: Db;
  pseudo: Pseudonymize;
  log: pino.Logger;
  durables?: Readonly<Record<string, string>>;
}) {
  const { js, db, pseudo, log, durables = {} } = opts;
  const deps = (tx: Tx): Deps => ({ store: createFactStore(tx), pseudo });
  const on = <T>(def: EventDef<T>, handler: (d: Deps, e: EventEnvelope<T>) => Promise<void>) => {
    const policy = SERVICE_POLICY.analytics.consume.find((c) => c.filter === def.type);
    if (!policy) throw new Error(`SERVICE_POLICY has no analytics consumer for ${def.type}`);
    return startConsumer<T, Tx>({
      js,
      db,
      log,
      def,
      handler: (e, tx) => handler(deps(tx), e),
      stream: policy.stream,
      durable: durables[def.type] ?? policy.durable,
    });
  };
  const running = await Promise.all([
    on(UserCreated, ingestMember),
    on(UserDeleted, (d, e) => purgeUser(d, e.data.userId)),
    on(AssessmentSummary, ingestAssessment),
    on(ResearchConsentChanged, ingestConsent),
    on(GroupChanged, ingestGroup),
    on(MembershipJoined, ingestJoined),
    on(MembershipLeft, ingestLeft),
    on(OccurrenceScheduled, ingestOccurrence),
    on(OccurrenceRescheduled, ingestOccurrence),
    on(OccurrenceCancelled, ingestOccurrence),
    on(RematchResolved, ingestRematch),
    on(MeetingStarted, ingestMeetingStarted),
    on(MeetingEnded, ingestMeetingEnded),
    on(AttendanceRecorded, ingestAttendance),
    on(DiaryEntrySaved, ingestDiary),
    on(RiskFlagged, ingestCompanionRisk),
  ]);
  return {
    ready: async () => (await Promise.all(running.map((c) => c.ready()))).every(Boolean),
    stop: async () => void (await Promise.all(running.map((c) => c.stop()))),
  };
}
