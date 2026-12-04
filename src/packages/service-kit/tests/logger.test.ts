import { expect, test } from 'vitest';
import { createLogger } from '../src/logger.js';
import { currentTraceparent, runWithTraceparent } from '../src/telemetry.js';

test('sensitive fields are redacted', () => {
  const lines: string[] = [];
  const log = createLogger({
    service: 't',
    destination: { write: (s: string) => lines.push(s) },
  });
  log.info(
    {
      req: { headers: { authorization: 'Bearer abc' } },
      body: { password: 'pw', thetas: [1], ok: 1 },
    },
    'x',
  );
  const out = lines.join('');
  expect(out).not.toContain('Bearer abc');
  expect(out).not.toContain('"pw"');
  expect(out).toContain('[redacted]');
  expect(out).toContain('"ok":1');
});

test('traceparent survives a round trip', async () => {
  const tp = '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01';
  expect(currentTraceparent()).toBeUndefined();
  await runWithTraceparent(tp, async () => {
    await Promise.resolve();
    expect(currentTraceparent()).toBe(tp);
  });
});
