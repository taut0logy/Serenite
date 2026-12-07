import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

const root = join(import.meta.dirname, '..', 'observability');
const read = (p: string) => readFileSync(join(root, p), 'utf8');

interface Target {
  datasource?: { uid?: string };
  rawSql?: string;
}
interface Panel {
  datasource?: { uid?: string };
  targets?: Target[];
}
const dashboards = Object.fromEntries(
  readdirSync(join(root, 'grafana/dashboards')).map((f) => [
    f,
    JSON.parse(read(`grafana/dashboards/${f}`)) as { panels: Panel[] },
  ]),
);

test('every dashboard panel uses a provisioned datasource uid and the analytics dashboard queries only report.daily or report.weekly', () => {
  const uids = new Set(
    [
      ...read('grafana/provisioning/datasources/datasources.yml').matchAll(/^ {4}uid: (\w+)$/gm),
    ].map((m) => m[1]),
  );
  expect(uids).toEqual(new Set(['prometheus', 'loki', 'tempo', 'analytics']));
  for (const d of Object.values(dashboards)) {
    for (const p of d.panels) {
      expect(uids).toContain(p.datasource?.uid);
      for (const t of p.targets ?? []) expect(uids).toContain(t.datasource?.uid);
    }
  }
  const sources = dashboards['analytics.json']!.panels.flatMap((p) => p.targets ?? []).flatMap(
    (t) => [...(t.rawSql ?? '').matchAll(/\b(?:from|join)\s+([\w."]+)/gi)].map((m) => m[1]),
  );
  expect(sources.length).toBeGreaterThan(0);
  for (const s of sources) expect(['report.daily', 'report.weekly']).toContain(s);
});

test('the collector scrub list removes url.full, url.query, url.path, db.statement, db.query.text and request headers', () => {
  const scrub = /attributes\/scrub:\n {4}actions:\n((?: {6}- .*\n)+)/.exec(
    read('collector.yml'),
  )![1]!;
  const deleted = [...scrub.matchAll(/key: ([\w.*]+), action: delete/g)].map((m) => m[1]);
  expect(deleted).toEqual(
    expect.arrayContaining([
      'url.full',
      'url.query',
      'url.path',
      'db.statement',
      'db.query.text',
      'http.request.header.*',
    ]),
  );
});
