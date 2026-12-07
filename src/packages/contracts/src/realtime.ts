import { z } from 'zod';
import { NOTIFICATION_KINDS } from './notify-events.js';

export const RT_PATH = '/v1/rt';

export const RT_CLOSE = {
  protocol: 4400,
  unauthorized: 4401,
  replaced: 4409,
  rateLimited: 4429,
  goingAway: 1001,
  unavailable: 1013,
} as const;

export const RT_LIMITS = {
  frameBytes: 8192,
  authTimeoutMs: 5000,
  reauthLeadMs: 60000,
  socketsPerUser: 5,
  pingMs: 25000,
  silentMs: 60000,
  frames: 10,
  framesWindowMs: 10000,
  preAuth: 500,
} as const;

export type RtCloseReason =
  | 'auth_timeout'
  | 'protocol'
  | 'token_invalid'
  | 'token_expired'
  | 'session_revoked'
  | 'user_mismatch'
  | 'account_deleted'
  | 'replaced'
  | 'rate_limited'
  | 'unavailable';

export const RtClientFrame = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('auth'), token: z.string().min(1).max(4096) }),
]);
export type RtClientFrame = z.infer<typeof RtClientFrame>;

export const RtServerFrame = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('ready'), expiresAt: z.iso.datetime() }),
  z.strictObject({ type: z.literal('reauth') }),
  z.strictObject({
    type: z.literal('notification'),
    id: z.string().min(1),
    kind: z.enum(NOTIFICATION_KINDS),
    createdAt: z.iso.datetime(),
  }),
]);
export type RtServerFrame = z.infer<typeof RtServerFrame>;
