import { z } from 'zod';
import { defineEvent } from './events.js';

const tick = (name: string) =>
  defineEvent({
    service: 'scheduler',
    aggregate: 'tick',
    name,
    version: 1,
    data: z.object({ at: z.iso.datetime() }),
  });

export const OccurrencesTick = tick('occurrences');
export const RematchTick = tick('rematch');

const id = z.string().min(1);

export const ReminderDue = defineEvent({
  service: 'scheduler',
  aggregate: 'reminder',
  name: 'due',
  version: 1,
  data: z.discriminatedUnion('kind', [
    z.strictObject({
      kind: z.literal('session'),
      offset: z.enum(['24h', '15m']),
      occurrenceId: id,
      groupId: id,
      startsAt: z.iso.datetime(),
    }),
    z.strictObject({ kind: z.literal('reassess'), userId: id, dueAt: z.iso.datetime() }),
  ]),
});

export const SchedulerUserPurged = defineEvent({
  service: 'scheduler',
  aggregate: 'user',
  name: 'purged',
  version: 1,
  data: z.strictObject({ userId: id }),
});
