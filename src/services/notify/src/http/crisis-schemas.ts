import { z } from 'zod';

const text = (max: number) => z.string().max(max);
const pair = (max: number) => z.strictObject({ en: text(max), bn: text(max).optional() });
const outPair = (max: number) => z.object({ en: text(max), bn: text(max) });

export const entryInput = z.strictObject({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,59}$/),
  name: pair(120),
  number: z.string().regex(/^\+?[0-9][0-9 ()-]{1,24}$/),
  kind: z.enum(['emergency', 'crisis', 'health']),
  hours: z.string().trim().min(1).max(120).optional(),
  note: pair(400).optional(),
});

export const draftBody = z.strictObject({
  entries: z
    .array(entryInput)
    .min(1)
    .max(30)
    .refine((e) => new Set(e.map((x) => x.id)).size === e.length),
});

const reason = z.string().trim().min(1).max(500);
export const signBody = z.strictObject({
  reason,
  verifiedOn: z.iso.date(),
});
export const cancelBody = z.strictObject({ reason });
export const idParams = z.object({ id: z.uuid() });

export const entryView = z.object({
  id: z.string(),
  name: outPair(120),
  number: z.string(),
  kind: z.enum(['emergency', 'crisis', 'health']),
  hours: z.string().optional(),
  note: outPair(400).optional(),
});

export const publicResponse = z.object({
  entries: z.array(entryView),
  verifiedOn: z.string().nullable(),
});

export const versionView = z.object({
  id: z.uuid(),
  status: z.enum(['draft', 'pending', 'active', 'retired', 'cancelled']),
  entries: z.array(entryView),
  draftedBy: z.string(),
  signedBy: z.string().nullable(),
  signedAt: z.iso.datetime().nullable(),
  liveAt: z.iso.datetime().nullable(),
  verifiedOn: z.string().nullable(),
  createdAt: z.iso.datetime(),
});

export const crisisListView = z.object({
  active: versionView.nullable(),
  drafts: z.array(versionView),
});

export const respondersView = z.object({
  responders: z.array(
    z.object({
      userId: z.string(),
      name: z.string(),
      push: z.boolean(),
      email: z.boolean(),
      lastActiveAt: z.iso.datetime().nullable(),
    }),
  ),
  fewerThanTwo: z.boolean(),
});
