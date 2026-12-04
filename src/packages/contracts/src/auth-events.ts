import { z } from 'zod';
import { defineEvent } from './events.js';

export const SessionRevoked = defineEvent({
  service: 'auth',
  aggregate: 'session',
  name: 'revoked',
  version: 1,
  data: z.object({ sessionId: z.string().min(1), expiresAt: z.iso.datetime() }),
});
