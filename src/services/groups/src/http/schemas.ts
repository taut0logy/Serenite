import { DOMAINS } from '@serenite/assessment-banks';
import { z } from 'zod';

const band = z.enum(['MINIMAL', 'MILD', 'MODERATE', 'SEVERE']);
const seed = z.record(z.enum(DOMAINS), z.number().min(-4).max(4));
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
  schedule: z.unknown().default(null),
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

export const groupView = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string(),
  tags: z.array(z.string()),
  minBand: band,
  maxBand: band,
  capacity: z.number().int(),
  memberCount: z.number().int(),
  hasFacilitator: z.boolean(),
  facilitatorName: z.string().nullable(),
  schedule: z.null(),
  nextOccurrence: z
    .object({ id: z.string(), startsAt: z.iso.datetime(), endsAt: z.iso.datetime() })
    .nullable(),
  isMember: z.boolean(),
  version: z.number().int(),
});

export const listResponse = z.object({
  items: z.array(groupView),
  nextCursor: z.string().nullable(),
});

export const facilitatorsResponse = z.object({
  items: z.array(z.object({ userId: z.string(), name: z.string() })),
});
