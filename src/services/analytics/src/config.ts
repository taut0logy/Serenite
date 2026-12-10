import { z } from 'zod';

const MIN_KEY_BYTES = 32;

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  NATS_URL: z.string().min(1),
  NATS_PASSWORD: z.string().min(1),
  AUTH_JWKS_URL: z.url(),
  ANALYTICS_PSEUDONYM_KEY: z
    .string()
    .regex(/^[A-Za-z0-9+/_-]+={0,2}$/)
    .transform((v) => Buffer.from(v, 'base64'))
    .refine((k) => k.length >= MIN_KEY_BYTES, 'pseudonym key must be 32 or more bytes')
    .refine((k) => k.some((b) => b !== k[0]), 'pseudonym key must not be one repeated byte'),
  ANALYTICS_ROLLUP_MS: z.coerce.number().int().min(60_000).max(86_400_000).default(900_000),
  ANALYTICS_LOOKBACK_DAYS: z.coerce.number().int().min(7).max(400).default(60),
});

export const parseConfig = (env: NodeJS.ProcessEnv) => {
  const c = schema.parse(env);
  return {
    databaseUrl: c.DATABASE_URL,
    natsUrl: c.NATS_URL,
    natsPassword: c.NATS_PASSWORD,
    jwksUrl: c.AUTH_JWKS_URL,
    pseudonymKey: c.ANALYTICS_PSEUDONYM_KEY,
    rollupMs: c.ANALYTICS_ROLLUP_MS,
    lookbackDays: c.ANALYTICS_LOOKBACK_DAYS,
  };
};

export type AnalyticsConfig = ReturnType<typeof parseConfig>;
