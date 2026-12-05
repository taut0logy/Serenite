import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { runSimulation } from '../../src/sim/report.js';

test('same seed, same bytes; a different seed differs', { timeout: 120_000 }, () => {
  const a = runSimulation({ respondents: 20, seed: 7 });
  expect(runSimulation({ respondents: 20, seed: 7 })).toBe(a);
  expect(runSimulation({ respondents: 20, seed: 8 })).not.toBe(a);
});

test('500 respondents equal oracle-500.txt byte for byte', { timeout: 120_000 }, () => {
  const oracle = readFileSync(new URL('./oracle-500.txt', import.meta.url), 'utf8');
  expect(runSimulation({ respondents: 500, seed: 20260830 })).toBe(oracle);
});
