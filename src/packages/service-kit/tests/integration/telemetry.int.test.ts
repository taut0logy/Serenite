import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { promisify } from 'node:util';
import { AckPolicy, jetstream, jetstreamManager } from '@nats-io/jetstream';
import type { NatsConnection } from '@nats-io/transport-node';
import { buildEnvelope, defineEvent } from '@serenite/contracts';
import pg from 'pg';
import { z } from 'zod';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { ensureDlqStream } from '../../src/admin.js';
import { KIT_DDL } from '../../src/messaging/sql.js';
import { connectAdmin } from '../helpers/nats.js';
import { testDatabaseUrl } from '../helpers/pg.js';
import { logsOf, pointsOf, spansOf, startOtlpStub, type OtlpStub } from './otlp-stub.js';

const run = promisify(execFile);
const Pinged = defineEvent({
  service: 'probe',
  aggregate: 'thing',
  name: 'pinged',
  version: 1,
  data: z.object({ n: z.number() }),
});
const TRACE_ID = '0af7651916cd43dd8448eb211c80319c';
const PARENT_SPAN_ID = 'b7ad6b7169203331';
const probe = `data:text/javascript,${encodeURIComponent(
  "import { registerHooks } from 'node:module'; registerHooks({ resolve(s, c, next) { if (s.includes('sdk-node')) console.error('SDK_LOADED'); return next(s, c); } });",
)}`;

const pool = new pg.Pool({ connectionString: testDatabaseUrl() });
let nc: NatsConnection;
let stub: OtlpStub;
let on = { stderr: '', durable: '' };
let off = { stderr: '', durable: '' };

const freePort = (): Promise<number> =>
  new Promise((resolve) => {
    const s = createServer().listen(0, () => {
      const { port } = s.address() as { port: number };
      s.close(() => resolve(port));
    });
  });

async function runFixture(
  endpoint: string | undefined,
): Promise<{ stderr: string; durable: string }> {
  const jsm = await jetstreamManager(nc);
  const stream = `M7T8_${randomUUID().slice(0, 8)}`;
  const durable = `m7t8-${randomUUID().slice(0, 8)}`;
  await jsm.streams.add({ name: stream, subjects: ['probe.>'] });
  await jsm.consumers.add(stream, {
    durable_name: durable,
    filter_subject: Pinged.type,
    ack_policy: AckPolicy.Explicit,
    max_deliver: 2,
    backoff: [100_000_000],
  });
  const envelope = buildEnvelope(Pinged, {
    subject: 'thing-1',
    aggregateVersion: 1,
    data: { n: 1 },
    traceparent: `00-${TRACE_ID}-${PARENT_SPAN_ID}-01`,
  });
  await jetstream(nc).publish(Pinged.type, JSON.stringify(envelope));
  const env = {
    ...process.env,
    DATABASE_URL: testDatabaseUrl(),
    FIXTURE_PORT: String(await freePort()),
    FIXTURE_INTERNAL_PORT: String(await freePort()),
    FIXTURE_STREAM: stream,
    FIXTURE_DURABLE: durable,
    FIXTURE_LINGER_MS: '4000',
    OTEL_SERVICE_NAME: 'fixture',
    OTEL_EXPORTER_OTLP_PROTOCOL: 'http/json',
    OTEL_METRIC_EXPORT_INTERVAL: '300',
    ...(endpoint ? { OTEL_EXPORTER_OTLP_ENDPOINT: endpoint } : {}),
  };
  if (!endpoint) delete env.OTEL_EXPORTER_OTLP_ENDPOINT;
  const args = [
    '--experimental-strip-types',
    '--import',
    probe,
    '--import',
    '@serenite/service-kit/telemetry',
  ];
  const { stderr } = await run('node', [...args, 'tests/integration/telemetry-fixture.ts'], {
    env,
    timeout: 60_000,
  });
  await jsm.streams.delete(stream);
  return { stderr, durable };
}

beforeAll(async () => {
  await run(process.execPath, [
    createRequire(import.meta.url).resolve('typescript/bin/tsc'),
    '-p',
    'tsconfig.build.json',
  ]);
  nc = await connectAdmin();
  await ensureDlqStream(await jetstreamManager(nc));
  await pool.query(KIT_DDL);
  await pool.query('truncate kit.outbox_event');
  await pool.query(
    `insert into kit.outbox_event (id, type, subject, envelope, created_at) values
     ($1, 'nostream.thing.created.v1', 'a', '{}', now() - interval '90 seconds'),
     ($2, 'nostream.thing.created.v1', 'b', '{}', now())`,
    [randomUUID(), randomUUID()],
  );
  stub = await startOtlpStub();
  off = await runFixture(undefined);
  on = await runFixture(stub.url);
}, 120_000);

afterAll(async () => {
  await pool.query('truncate kit.outbox_event');
  await pool.end();
  await nc.close();
  await stub.close();
});

test('telemetry off: the fixture without an endpoint never loads @opentelemetry/sdk-node', () => {
  expect(on.stderr).toContain('SDK_LOADED');
  expect(off.stderr).not.toContain('SDK_LOADED');
});

test('a request produces a server span with http.route and no url.query, and no span for /readyz', () => {
  const spans = spansOf(stub.bodies.traces);
  const server = spans.filter((s) => s.kind === 2 && s.attrs['http.route'] === '/v1/things/:id');
  expect(server.length).toBeGreaterThan(0);
  for (const s of spans) {
    expect(Object.keys(s.attrs)).not.toContain('url.query');
    expect(JSON.stringify(s)).not.toMatch(/person@example|user-7f3a|\/readyz|\/healthz/);
  }
});

test('the request histogram has route, method and status_class labels and no id', () => {
  const points = pointsOf(stub.bodies.metrics, 'serenite.http.server.duration');
  expect(points.map((p) => p.attrs)).toEqual([
    { route: '/v1/things/:id', method: 'GET', status_class: '2xx' },
  ]);
});

test('log records reach the OTLP stub with password, thetas and token as [redacted]', () => {
  const record = logsOf(stub.bodies.logs).find((l) => JSON.stringify(l).includes('fixture log'));
  const text = JSON.stringify(record);
  expect(text).toContain('[redacted]');
  expect(text).not.toMatch(/pw-secret|tok-secret|0\.5/);
});

test('exit (part): a handler failing max_deliver times counts one dead_letter and puts the message on dlq.<durable>', async () => {
  const counts = pointsOf(stub.bodies.metrics, 'serenite.consumer.messages').filter(
    (p) => p.attrs['durable'] === on.durable,
  );
  expect(counts.map((p) => [p.attrs['outcome'], p.value]).sort()).toEqual([
    ['dead_letter', 1],
    ['retry', 1],
  ]);
  const jsm = await jetstreamManager(nc);
  const info = await jsm.streams.info('DLQ', { subjects_filter: `dlq.${on.durable}` });
  expect(info.state.subjects?.[`dlq.${on.durable}`]).toBe(1);
  await jsm.streams.purge('DLQ', { filter: `dlq.${on.durable}` });
});

test('consumer span is a child of the envelope traceparent; outbox gauges report pending rows and oldest age', () => {
  const spans = spansOf(stub.bodies.traces).filter(
    (s) => s.attrs['serenite.durable'] === on.durable,
  );
  expect(spans).toHaveLength(2);
  for (const s of spans) {
    expect(s).toMatchObject({ kind: 5, name: `process ${Pinged.type}`, traceId: TRACE_ID });
    expect(s.parentSpanId).toBe(PARENT_SPAN_ID);
    expect(s.attrs['messaging.destination.name']).toBe(Pinged.type);
  }
  const pending = pointsOf(stub.bodies.metrics, 'serenite.outbox.pending').at(-1);
  const oldest = pointsOf(stub.bodies.metrics, 'serenite.outbox.oldest_age').at(-1);
  expect(pending?.value).toBe(2);
  expect(oldest?.value).toBeGreaterThanOrEqual(90);
});
