import { DOMAINS } from '@serenite/assessment-banks';
import { z } from 'zod';

const band = z.enum(['MINIMAL', 'MILD', 'MODERATE', 'SEVERE']);
const seed = z.record(z.enum(DOMAINS), z.number().min(-4).max(4));
export const schedule = z.object({
  cadence: z.enum(['weekly', 'biweekly', 'monthly']),
  weekday: z.number().int().min(0).max(6).optional(),
  dayOfMonth: z.number().int().min(1).max(31).optional(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  durationMinutes: z.number().int().min(30).max(180),
  timezone: z.string().min(1).max(64).default('Asia/Dhaka'),
  anchorDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const fields = {
  name: z.string().min(1).max(80),
  description: z.string().max(500),
  tags: z.array(z.string().min(1).max(24)).max(5),
  seed,
  minBand: band,
  maxBand: band,
  capacity: z.number().int().min(3).max(12),
};

export const createBody = z.object({
  ...fields,
  capacity: fields.capacity.default(12),
  schedule: schedule.nullable().default(null),
});

export const patchBody = z
  .object({ expectedVersion: z.number().int().min(1) })
  .extend(z.object(fields).partial().shape);

export const idParams = z.object({ id: z.uuid() });

export const listQuery = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().max(300).optional(),
  ids: z
    .string()
    .transform((s) => s.split(','))
    .pipe(z.array(z.uuid()).max(20))
    .optional(),
});

export const facilitatorBody = z.object({ userId: z.string().min(1).max(200).nullable() });

const sessionStateSchema = z.enum(['upcoming', 'live', 'ended']);

export const groupView = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string(),
  tags: z.array(z.string()),
  minBand: band,
  maxBand: band,
  capacity: z.number().int(),
  waitlist: z.boolean(),
  memberCount: z.number().int(),
  hasFacilitator: z.boolean(),
  facilitatorName: z.string().nullable(),
  schedule: schedule.nullable(),
  nextOccurrence: z
    .object({
      id: z.string(),
      startsAt: z.iso.datetime(),
      endsAt: z.iso.datetime(),
      session: sessionStateSchema,
    })
    .nullable(),
  isMember: z.boolean(),
  isFacilitator: z.boolean(),
  version: z.number().int(),
});

export const listResponse = z.object({
  items: z.array(groupView),
  nextCursor: z.string().nullable(),
});

export const facilitatorsResponse = z.object({
  items: z.array(z.object({ userId: z.string(), name: z.string() })),
});

export const scheduleBody = z.object({
  schedule: schedule.nullable(),
  from: z.union([z.literal('now'), z.uuid()]),
});

export const occurrenceIdParams = z.object({ id: z.uuid() });

export const occurrenceView = z.object({
  id: z.uuid(),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  status: z.enum(['scheduled', 'cancelled']),
  session: sessionStateSchema,
});

export const moveBody = z.object({ startsAt: z.coerce.date(), endsAt: z.coerce.date() });

export const occurrencesQuery = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().max(300).optional(),
});

export const occurrencesResponse = z.object({
  items: z.array(occurrenceView),
  nextCursor: z.string().nullable(),
});

export const joinTokenResponse = z.object({
  token: z.string(),
  expiresAt: z.iso.datetime(),
  role: z.enum(['facilitator', 'participant']),
});
