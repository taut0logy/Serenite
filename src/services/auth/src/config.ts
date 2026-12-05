import { z } from 'zod';

const isDevExample = (v: string): boolean =>
  v.startsWith('dev-') || Buffer.from(v, 'base64').toString().startsWith('dev-');

export const parseSecrets = (env: NodeJS.ProcessEnv) => {
  const production = env['NODE_ENV'] === 'production';
  const notDev = (v: string): boolean => !production || !isDevExample(v);
  const secret = z
    .string()
    .min(32)
    .refine((v) => !/change.?me/i.test(v), 'placeholder value')
    .refine(notDev, 'development example value');
  return z
    .object({
      BETTER_AUTH_SECRET: secret,
      ALTCHA_HMAC_KEY: secret,
      KEY_ENCRYPTION_KEY: z.string().refine(notDev, 'development example value'),
    })
    .parse(env);
};
