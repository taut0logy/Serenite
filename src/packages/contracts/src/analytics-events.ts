import { z } from 'zod';
import { defineEvent } from './events.js';

export const AnalyticsUserPurged = defineEvent({
  service: 'analytics',
  aggregate: 'user',
  name: 'purged',
  version: 1,
  data: z.strictObject({ userId: z.string().min(1) }),
});
