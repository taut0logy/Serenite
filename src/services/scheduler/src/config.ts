import { z } from 'zod';

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  NATS_URL: z.string().min(1),
  NATS_PASSWORD: z.string().min(1),
  SCHEDULER_DAILY_AT: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .default('03:00'),
  SCHEDULER_POLL_MS: z.coerce.number().int().min(500).max(60_000).default(5000),
});

export const parseConfig = (env: NodeJS.ProcessEnv) => {
  const c = schema.parse(env);
  return {
    databaseUrl: c.DATABASE_URL,
    natsUrl: c.NATS_URL,
    natsPassword: c.NATS_PASSWORD,
    dailyAt: c.SCHEDULER_DAILY_AT,
    pollMs: c.SCHEDULER_POLL_MS,
  };
};

export type SchedulerConfig = ReturnType<typeof parseConfig>;
