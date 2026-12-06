import { z } from 'zod';

export const EXAMPLE_SESSION_SECRET = 'ZGV2LW1lZXQtc2Vzc2lvbi1zZWNyZXQtbm90LWZvci1wcm9k';

const text = z.string().min(1);
const ms = z.coerce.number().int().positive();
const base64 = z
  .string()
  .regex(/^[A-Za-z0-9+/]+={0,2}$/, 'must be base64')
  .refine((s) => Buffer.from(s, 'base64').length >= 32, 'must decode to at least 32 bytes');

const Env = z.object({
  NODE_ENV: z.string().optional(),
  DATABASE_URL: text,
  NATS_URL: text,
  NATS_PASSWORD: text,
  AUTH_JWKS_URL: z.url(),
  GROUPS_JWKS_URL: z.url(),
  MEET_SESSION_SECRET: base64,
  MEET_ANNOUNCED_ADDRESS: z.string().optional(),
  MEET_RTC_PORT_BASE: z.coerce.number().int().min(1024).max(65000).default(40000),
  MEET_WORKERS: z.coerce.number().int().min(1).max(4).default(1),
  MEET_TURN_URLS: z.string().default(''),
  MEET_TURN_SECRET: z.string().default(''),
  MEET_SUBSCRIBE: z.enum(['viewport', 'all']).default('viewport'),
  MEET_RECONNECT_GRACE_MS: ms.default(30_000),
  MEET_FACILITATOR_ABSENCE_MS: ms.default(120_000),
  MEET_END_WARNING_MS: ms.default(300_000),
});

export interface MeetConfig {
  databaseUrl: string;
  natsUrl: string;
  natsPassword: string;
  authJwksUrl: string;
  groupsJwksUrl: string;
  sessionSecret: Uint8Array;
  announcedAddress: string;
  rtcPortBase: number;
  workers: number;
  turnUrls: string[];
  turnSecret: string;
  subscribe: 'viewport' | 'all';
  reconnectGraceMs: number;
  facilitatorAbsenceMs: number;
  endWarningMs: number;
}

export function parseConfig(env: NodeJS.ProcessEnv): MeetConfig {
  const e = Env.parse(env);
  const production = e.NODE_ENV === 'production';
  if (
    !['development', 'test'].includes(e.NODE_ENV ?? '') &&
    e.MEET_SESSION_SECRET === EXAMPLE_SESSION_SECRET
  ) {
    throw new Error('MEET_SESSION_SECRET is the example value');
  }
  const announcedAddress = e.MEET_ANNOUNCED_ADDRESS || (production ? '' : '127.0.0.1');
  if (!announcedAddress) throw new Error('MEET_ANNOUNCED_ADDRESS is required in production');
  const turnUrls = e.MEET_TURN_URLS.split(',')
    .map((u) => u.trim())
    .filter(Boolean);
  if ((production || turnUrls.length > 0) && !e.MEET_TURN_SECRET) {
    throw new Error('MEET_TURN_SECRET is required in production or when MEET_TURN_URLS is set');
  }
  return {
    databaseUrl: e.DATABASE_URL,
    natsUrl: e.NATS_URL,
    natsPassword: e.NATS_PASSWORD,
    authJwksUrl: e.AUTH_JWKS_URL,
    groupsJwksUrl: e.GROUPS_JWKS_URL,
    sessionSecret: new Uint8Array(Buffer.from(e.MEET_SESSION_SECRET, 'base64')),
    announcedAddress,
    rtcPortBase: e.MEET_RTC_PORT_BASE,
    workers: e.MEET_WORKERS,
    turnUrls,
    turnSecret: e.MEET_TURN_SECRET,
    subscribe: e.MEET_SUBSCRIBE,
    reconnectGraceMs: e.MEET_RECONNECT_GRACE_MS,
    facilitatorAbsenceMs: e.MEET_FACILITATOR_ABSENCE_MS,
    endWarningMs: e.MEET_END_WARNING_MS,
  };
}
