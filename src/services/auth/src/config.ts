import { z } from 'zod';

const secret = z
  .string()
  .min(32)
  .refine((v) => !/change.?me/i.test(v), 'placeholder value');

export const parseSecrets = (env: NodeJS.ProcessEnv) =>
  z.object({ BETTER_AUTH_SECRET: secret, ALTCHA_HMAC_KEY: secret }).parse(env);
