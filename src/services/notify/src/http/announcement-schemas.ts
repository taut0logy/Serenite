import { z } from 'zod';
import { AUDIENCES, CHANNELS } from '../domain/announcement.js';

const pair = (max: number) =>
  z.strictObject({ en: z.string().max(max), bn: z.string().max(max).optional() });
const outPair = (max: number) => z.object({ en: z.string().max(max), bn: z.string().max(max) });

export const audience = z.enum(AUDIENCES);

export const previewBody = z.strictObject({ audience });
export const previewView = z.object({ audienceCount: z.number().int().min(0) });

export const createBody = z.strictObject({
  title: pair(120),
  body: pair(2000),
  audience,
  channels: z.array(z.enum(CHANNELS)).min(1).max(2),
  service: z.boolean().default(false),
  sendAt: z.iso.datetime().optional(),
  reason: z.string().trim().min(1).max(500),
});

export const announcementView = z.object({
  id: z.uuid(),
  title: outPair(120),
  body: outPair(2000),
  audience,
  channels: z.array(z.enum(CHANNELS)),
  service: z.boolean(),
  sendAt: z.iso.datetime(),
  sentAt: z.iso.datetime().nullable(),
  cancelledAt: z.iso.datetime().nullable(),
  createdBy: z.string(),
  createdAt: z.iso.datetime(),
});

export const announcementListView = z.object({ items: z.array(announcementView) });
