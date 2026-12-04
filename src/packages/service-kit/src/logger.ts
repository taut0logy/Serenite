import type { FastifyRequest } from 'fastify';
import pino from 'pino';

const KEYS = ['password', 'token', 'encryptedData', 'responses', 'content', 'plaintext', 'thetas'];

// pino wildcards match one level, so cover top level plus depths one to three.
export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  ...KEYS.flatMap((k) => [k, `*.${k}`, `*.*.${k}`, `*.*.*.${k}`]),
];

// URLs can carry tokens in the path or query, so log the route template only.
const req = (r: Partial<Pick<FastifyRequest, 'id' | 'method' | 'routeOptions'>>) => ({
  id: r.id,
  method: r.method,
  route: r.routeOptions?.url,
});

// Driver errors (e.g. Postgres detail, where, parameters) can echo row values.
const err = (e: unknown) => {
  if (!(e instanceof Error)) return e;
  const code = (e as { code?: unknown }).code;
  return {
    type: e.name,
    message: e.message,
    ...(code === undefined ? {} : { code }),
    stack: e.stack,
  };
};

export function createLogger(opts: {
  service: string;
  level?: string;
  destination?: pino.DestinationStream;
}): pino.Logger {
  return pino(
    {
      name: opts.service,
      level: opts.level ?? process.env.LOG_LEVEL ?? 'info',
      redact: { paths: REDACT_PATHS, censor: '[redacted]' },
      serializers: { req, err },
    },
    opts.destination,
  );
}
