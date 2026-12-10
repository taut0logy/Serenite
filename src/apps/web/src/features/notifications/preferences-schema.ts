import { z } from 'zod';

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const channels = z.strictObject({ email: z.boolean(), push: z.boolean() });

export const preferencesSchema = z.strictObject({
  categories: z.strictObject({
    sessions: channels,
    checkins: channels,
    support: channels,
    suggestions: channels,
    announcements: channels,
    staff: z.strictObject({ push: z.boolean() }).exactOptional(),
  }),
  quietHours: z.strictObject({ start: hhmm, end: hhmm }).nullable(),
  timeZone: z.string().min(1).max(64),
  locale: z.enum(['en', 'bn']),
  version: z.number().int().min(0),
});

export type PreferencesBody = z.infer<typeof preferencesSchema>;
