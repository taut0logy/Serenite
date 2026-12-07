import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export type Signal = 'traces' | 'metrics' | 'logs';
export interface OtlpStub {
  url: string;
  bodies: Record<Signal, unknown[]>;
  close(): Promise<void>;
}

export async function startOtlpStub(): Promise<OtlpStub> {
  const bodies: Record<Signal, unknown[]> = { traces: [], metrics: [], logs: [] };
  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const signal = /^\/v1\/(traces|metrics|logs)$/.exec(req.url ?? '')?.[1] as Signal | undefined;
      if (signal) bodies[signal].push(JSON.parse(Buffer.concat(chunks).toString()));
      res.writeHead(signal ? 200 : 404, { 'content-type': 'application/json' }).end('{}');
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    bodies,
    close: () => new Promise((r) => server.close(() => r())),
  };
}

interface KeyValue {
  key: string;
  value: { stringValue?: string; intValue?: string | number; doubleValue?: number };
}
export type Attrs = Record<string, string | number | undefined>;

export const attrsOf = (kvs: KeyValue[] = []): Attrs =>
  Object.fromEntries(
    kvs.map(({ key, value }) => [
      key,
      value.stringValue ??
        (value.intValue === undefined ? value.doubleValue : Number(value.intValue)),
    ]),
  );

interface RawSpan {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  name: string;
  kind: number;
  attributes?: KeyValue[];
}
export interface Span extends Omit<RawSpan, 'attributes'> {
  attrs: Attrs;
}

export const spansOf = (bodies: unknown[]): Span[] =>
  (
    bodies as {
      resourceSpans: { scopeSpans: { spans: RawSpan[] }[] }[];
    }[]
  ).flatMap((b) =>
    b.resourceSpans.flatMap((r) =>
      r.scopeSpans.flatMap((s) => s.spans.map((p) => ({ ...p, attrs: attrsOf(p.attributes) }))),
    ),
  );

interface DataPoint {
  attributes?: KeyValue[];
  asInt?: string | number;
  asDouble?: number;
  count?: string | number;
}
export interface Point {
  attrs: Attrs;
  value: number;
}

interface RawMetric {
  name: string;
  sum?: { dataPoints: DataPoint[] };
  gauge?: { dataPoints: DataPoint[] };
  histogram?: { dataPoints: DataPoint[] };
}

// Cumulative exports repeat each series; the latest value per label set wins.
export const pointsOf = (bodies: unknown[], name: string): Point[] => {
  const latest = new Map<string, Point>();
  const batches = bodies as { resourceMetrics: { scopeMetrics: { metrics: RawMetric[] }[] }[] }[];
  for (const m of batches
    .flatMap((b) => b.resourceMetrics)
    .flatMap((r) => r.scopeMetrics)
    .flatMap((s) => s.metrics)
    .filter((x) => x.name === name)) {
    for (const d of (m.sum ?? m.gauge ?? m.histogram)?.dataPoints ?? []) {
      const attrs = attrsOf(d.attributes);
      latest.set(JSON.stringify(attrs), {
        attrs,
        value: Number(d.count ?? d.asInt ?? d.asDouble),
      });
    }
  }
  return [...latest.values()];
};

interface RawLog {
  body?: { stringValue?: string };
  attributes?: KeyValue[];
}
export const logsOf = (bodies: unknown[]): { body: string | undefined; attrs: Attrs }[] =>
  (bodies as { resourceLogs: { scopeLogs: { logRecords: RawLog[] }[] }[] }[]).flatMap((b) =>
    b.resourceLogs.flatMap((r) =>
      r.scopeLogs.flatMap((s) =>
        s.logRecords.map((l) => ({ body: l.body?.stringValue, attrs: attrsOf(l.attributes) })),
      ),
    ),
  );
