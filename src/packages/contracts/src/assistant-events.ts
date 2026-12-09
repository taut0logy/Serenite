import { z } from 'zod';
import { defineEvent } from './events.js';

const userId = z.string().min(1);
const at = z.iso.datetime();

export const RiskFlagged = defineEvent({
  service: 'assistant',
  aggregate: 'risk',
  name: 'flagged',
  version: 1,
  data: z.strictObject({ userId, level: z.number().int().min(1).max(3), at }),
});

export const ContactAlerted = defineEvent({
  service: 'assistant',
  aggregate: 'contact',
  name: 'alerted',
  version: 1,
  data: z.strictObject({
    userId,
    contactId: z.string().min(1),
    channel: z.enum(['sms', 'email']),
    at,
  }),
});
