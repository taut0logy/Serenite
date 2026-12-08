import { metrics, type Attributes, type Counter, type Meter } from '@opentelemetry/api';
import type { ZodApp } from './server.js';
import type { SqlDb } from './messaging/sql.js';

export const meter = (): Meter => metrics.getMeter('serenite');

export function zeroedCounter(name: string, description: string, series: Attributes[]): Counter {
  const counter = meter().createCounter(name, { description });
  for (const attrs of series) counter.add(0, attrs);
  return counter;
}

const HEALTH = new Set(['/healthz', '/readyz']);

export function registerHttpMetrics(app: ZodApp): void {
  const duration = meter().createHistogram('serenite.http.server.duration', {
    unit: 's',
    description: 'Server request duration',
    advice: { explicitBucketBoundaries: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10] },
  });
  app.addHook('onResponse', (req, reply, done) => {
    const route = req.routeOptions.url;
    if (!route || !HEALTH.has(route)) {
      duration.record(reply.elapsedTime / 1000, {
        route: route ?? 'unmatched',
        method: req.method,
        status_class: `${Math.floor(reply.statusCode / 100)}xx`,
      });
    }
    done();
  });
}

interface OutboxStats {
  pending: number | string;
  oldest: number | string | null;
}

export function observeOutbox(db: SqlDb): void {
  const pending = meter().createObservableGauge('serenite.outbox.pending', {
    description: 'Unpublished outbox rows',
  });
  const oldest = meter().createObservableGauge('serenite.outbox.oldest_age', {
    unit: 's',
    description: 'Age of the oldest unpublished outbox row',
  });
  let inFlight: Promise<OutboxStats | undefined> | undefined;
  meter().addBatchObservableCallback(
    async (result) => {
      inFlight ??= db
        .$queryRawUnsafe<OutboxStats[]>(
          `select count(*)::int as pending,
             extract(epoch from now() - min(created_at))::float8 as oldest
           from kit.outbox_event where published_at is null`,
        )
        .then((rows) => rows[0])
        .catch(() => undefined)
        .finally(() => (inFlight = undefined));
      const row = await inFlight;
      if (!row) return;
      result.observe(pending, Number(row.pending));
      result.observe(oldest, Number(row.oldest ?? 0));
    },
    [pending, oldest],
  );
}
