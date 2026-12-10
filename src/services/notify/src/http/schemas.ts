import { NOTIFICATION_KINDS } from '@serenite/contracts';
import { z } from 'zod';

const b64url = (bytes: number) =>
  z
    .string()
    .max(256)
    .regex(/^[A-Za-z0-9_-]+$/)
    .refine((s) => Buffer.from(s, 'base64url').length === bytes);

export const listQuery = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.uuid().optional(),
});

export const item = z.object({
  id: z.uuid(),
  kind: z.enum(NOTIFICATION_KINDS),
  ref: z.object({
    groupId: z.string().optional(),
    occurrenceId: z.string().optional(),
    threadId: z.string().optional(),
    proposalId: z.string().optional(),
    announcementId: z.string().optional(),
  }),
  createdAt: z.iso.datetime(),
  readAt: z.iso.datetime().nullable(),
  announcement: z
    .object({
      title: z.object({ en: z.string(), bn: z.string() }),
      body: z.object({ en: z.string(), bn: z.string() }),
    })
    .nullable(),
});

export const readBody = z.union([
  z.strictObject({ ids: z.array(z.uuid()).min(1).max(100) }),
  z.strictObject({ all: z.literal(true) }),
]);

const channels = z.strictObject({ email: z.boolean(), push: z.boolean() });
const quiet = z.strictObject({ start: z.string().max(5), end: z.string().max(5) });
const base = {
  quietHours: quiet.nullable(),
  timeZone: z.string().min(1).max(64),
  locale: z.enum(['en', 'bn']),
  version: z.number().int().min(0),
};

export const preferencesBody = z.strictObject({
  categories: z.strictObject({
    sessions: channels,
    checkins: channels,
    support: channels,
    suggestions: channels,
    announcements: channels.optional(),
    staff: z.strictObject({ push: z.boolean() }).optional(),
  }),
  ...base,
});

export const defaultsBody = z.strictObject({
  locale: z.enum(['en', 'bn']),
  timeZone: z.string().min(1).max(64),
});

export const preferencesView = z.object({
  categories: z.object({
    sessions: channels,
    checkins: channels,
    support: channels,
    suggestions: channels,
    announcements: channels.optional(),
    staff: channels.optional(),
  }),
  ...base,
});

export const preferencesWithStaff = preferencesView.extend({ staff: z.boolean() });

export const deviceBody = z.strictObject({
  kind: z.literal('webpush'),
  endpoint: z.url().max(2048),
  keys: z.strictObject({ p256dh: b64url(65), auth: b64url(16) }),
});

export const deviceView = z.object({
  id: z.uuid(),
  kind: z.literal('webpush'),
  createdAt: z.iso.datetime(),
  lastSuccessAt: z.iso.datetime().nullable(),
});

export const idParams = z.object({ id: z.uuid() });
