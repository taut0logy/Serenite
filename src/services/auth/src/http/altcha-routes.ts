import type { ZodApp } from '@serenite/service-kit';
import { z } from 'zod';

const challengeSchema = z.object({
  parameters: z.object({
    algorithm: z.string(),
    nonce: z.string(),
    salt: z.string(),
    cost: z.number(),
    keyLength: z.number(),
    keyPrefix: z.string(),
    keySignature: z.string().optional(),
    memoryCost: z.number().optional(),
    parallelism: z.number().optional(),
    expiresAt: z.number().optional(),
    data: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
  }),
  signature: z.string().optional(),
  codeChallenge: z
    .object({ image: z.string(), audio: z.string().optional(), length: z.number().optional() })
    .optional(),
});

export interface AltchaIssuer {
  challenge(): Promise<z.infer<typeof challengeSchema>>;
}

export function registerAltchaRoutes(app: ZodApp, altcha: AltchaIssuer): void {
  // Swagger only collects routes from plugins registered after it.
  void app.register((r: ZodApp, _opts, done) => {
    r.get(
      '/v1/auth/altcha',
      { schema: { response: { 200: challengeSchema } } },
      async (_req, reply) =>
        reply.header('cache-control', 'no-store').send(await altcha.challenge()),
    );
    done();
  });
}
