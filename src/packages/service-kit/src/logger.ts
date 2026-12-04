import type { FastifyRequest } from 'fastify';
import pino from 'pino';

export const SENSITIVE_KEYS: ReadonlySet<string> = new Set([
  'password',
  'token',
  'encryptedData',
  'responses',
  'content',
  'plaintext',
  'thetas',
  'authorization',
  'cookie',
]);

const isPlain = (v: unknown): v is Record<string, unknown> => {
  const proto: unknown = v === null || typeof v !== 'object' ? undefined : Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
};

// Errors and other class instances are left for their serializers.
function scrub(value: unknown, seen: WeakSet<object>): unknown {
  if (Array.isArray(value) || isPlain(value)) {
    if (seen.has(value)) return '[circular]';
    seen.add(value);
    if (Array.isArray(value)) return value.map((v) => scrub(v, seen));
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [
        k,
        SENSITIVE_KEYS.has(k) ? '[redacted]' : scrub(v, seen),
      ]),
    );
  }
  return value;
}

// URLs can carry tokens in the path or query, so log the route template only.
const req = (r: Partial<Pick<FastifyRequest, 'id' | 'method' | 'routeOptions'>>) => ({
  id: r.id,
  method: r.method,
  route: r.routeOptions?.url,
});

const MAX_CAUSE_DEPTH = 5;

// Driver errors (e.g. Postgres detail, where, parameters) can echo row values.
const err = (e: unknown, depth = 1): unknown => {
  if (!(e instanceof Error)) return e;
  const code = (e as { code?: unknown }).code;
  return {
    type: e.name,
    message: e.message,
    ...(code === undefined ? {} : { code }),
    stack: e.stack,
    ...(e.cause instanceof Error && depth < MAX_CAUSE_DEPTH
      ? { cause: err(e.cause, depth + 1) }
      : {}),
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
      formatters: { log: (obj) => scrub(obj, new WeakSet()) as Record<string, unknown> },
      serializers: { req, err },
    },
    opts.destination,
  );
}
