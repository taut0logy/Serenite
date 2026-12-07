import { z } from 'zod';

const Env = z.object({
  NATS_URL: z.string().min(1),
  NATS_PASSWORD: z.string().min(1),
  AUTH_JWKS_URL: z.url(),
  RT_MAX_SOCKETS: z.coerce.number().int().positive().default(5000),
});

export const parseConfig = (env: NodeJS.ProcessEnv) => {
  const e = Env.parse(env);
  return {
    natsUrl: e.NATS_URL,
    natsPassword: e.NATS_PASSWORD,
    authJwksUrl: e.AUTH_JWKS_URL,
    maxSockets: e.RT_MAX_SOCKETS,
  };
};
