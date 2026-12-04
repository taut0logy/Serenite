import { createHash } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { AppError } from './errors.js';
import type { SqlDb } from './messaging/sql.js';

declare module 'fastify' {
  interface FastifyContextConfig {
    idempotent?: boolean;
  }
}

interface Claim {
  user: string;
  route: string;
  key: string;
}

interface Row {
  request_hash: string;
  status: number | null;
  body: unknown;
}

// An in-progress claim older than the 60 s lease belongs to a crashed process; take it over.
const CLAIM = `insert into kit.idempotency_key (user_id, route, key, request_hash)
  values ($1, $2, $3, $4)
  on conflict (user_id, route, key) do update
    set request_hash = excluded.request_hash, status = null, body = null, created_at = now()
    where idempotency_key.created_at < now() - $5::float8 * interval '1 hour'
      or (idempotency_key.status is null and idempotency_key.created_at < now() - interval '60 seconds')
  returning 1 as claimed`;
const WHERE = 'where user_id = $1 and route = $2 and key = $3';

export function registerIdempotency(
  app: FastifyInstance,
  db: SqlDb,
  opts: { ttlHours?: number } = {},
): void {
  const ttl = opts.ttlHours ?? 24;
  const claims = new WeakMap<FastifyRequest, Claim>();
  const args = (c: Claim) => [c.user, c.route, c.key];

  app.addHook('preHandler', async (req, reply) => {
    const key = req.headers['idempotency-key'];
    if (!req.routeOptions.config.idempotent || typeof key !== 'string' || !req.user) return;
    if (!/^[!-~]{1,255}$/.test(key)) throw new AppError('idempotency.invalid_key', 400);
    const claim = { user: req.user.userId, route: `${req.method} ${req.routeOptions.url}`, key };
    const hash = createHash('sha256')
      .update(JSON.stringify(req.body ?? null))
      .digest('hex');
    const won = await db.$queryRawUnsafe<unknown[]>(CLAIM, ...args(claim), hash, ttl);
    if (won.length > 0) {
      claims.set(req, claim);
      return;
    }
    const [row] = await db.$queryRawUnsafe<Row[]>(
      `select request_hash, status, body from kit.idempotency_key ${WHERE}`,
      ...args(claim),
    );
    if (!row) throw new AppError('idempotency.in_progress', 409);
    if (row.request_hash !== hash) throw new AppError('idempotency.key_reused', 422);
    if (row.status === null) throw new AppError('idempotency.in_progress', 409);
    reply.status(row.status);
    if (row.status >= 400) reply.type('application/problem+json');
    return reply.send(row.body ?? undefined);
  });

  app.addHook('onSend', async (req, reply, payload) => {
    const claim = claims.get(req);
    if (!claim) return payload;
    if (reply.statusCode >= 500) {
      await db.$executeRawUnsafe(`delete from kit.idempotency_key ${WHERE}`, ...args(claim));
      return payload;
    }
    let body: string | null = null;
    if (typeof payload === 'string') {
      try {
        body = JSON.stringify(JSON.parse(payload));
      } catch {
        body = null;
      }
    }
    await db.$executeRawUnsafe(
      `update kit.idempotency_key set status = $4, body = $5::jsonb ${WHERE}`,
      ...args(claim),
      reply.statusCode,
      body,
    );
    return payload;
  });

  // A request that died before onSend must not leave its key stuck in progress.
  app.addHook('onResponse', async (req) => {
    const claim = claims.get(req);
    if (claim) {
      await db.$executeRawUnsafe(
        `delete from kit.idempotency_key ${WHERE} and status is null`,
        ...args(claim),
      );
    }
  });
}
