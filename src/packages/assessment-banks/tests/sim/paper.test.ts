import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { NOISE_LEVELS } from '../../src/sim/config.js';
import { runSimulation } from '../../src/sim/report.js';
import { SWEEP_HEADER, SWEEP_SEEDS, sweepRows } from '../../src/sim/sweep.js';

const read = (name: string): string => readFileSync(new URL(name, import.meta.url), 'utf8');
let cached: string | undefined;
const run = (): string => (cached ??= runSimulation({ respondents: 10_000, seed: 20260830 }));

test('10000 respondents equal oracle-10000.txt byte for byte', { timeout: 600_000 }, () => {
  expect(run()).toBe(read('./oracle-10000.txt'));
});

const nums = (line: string): number[] => (line.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
const within = (a: number[], b: number[], tol: number): void => {
  expect(a).toHaveLength(b.length);
  a.forEach((x, i) => expect(Math.abs(x - b[i]!)).toBeLessThanOrEqual(tol + 1e-9));
};

test('paper agreement within Monte Carlo error', { timeout: 600_000 }, () => {
  const got = run().split('\n');
  const ref = read('./paper-study1.reference.txt').split('\n');
  const start = ref.findIndex((l) => l.startsWith('Condition'));
  expect(got.slice(0, start - 2)).toEqual(ref.slice(0, start - 2));

  for (let i = 0; i < 4; i++) {
    const g = nums(got[start + 1 + i]!.slice(10));
    const r = nums(ref[start + 1 + i]!.slice(10));
    within([g[1]!, g[2]!, g[3]!, g[4]!, g[7]!], [r[1]!, r[2]!, r[3]!, r[4]!, r[7]!], 0.01);
    within([g[5]!], [r[5]!], 1);
    within([g[6]!], [r[6]!], 0.5);
  }

  const line = (lines: string[], prefix: string): string =>
    lines.find((l) => l.startsWith(prefix))!;
  const exposure = 'Max exposure';
  within(nums(line(got, exposure)), nums(line(ref, exposure)), 0.02);
  const distinct = 'Distinct adaptive';
  expect(line(got, distinct)).toBe(line(ref, distinct));
  const sitting = 'Median items per SITTING';
  within(nums(line(got, sitting)), nums(line(ref, sitting)), 1);

  const dStart = ref.findIndex((l) => l.startsWith('  domain'));
  for (let i = 1; i <= 6; i++) {
    const g = nums(got[dStart + i]!.slice(14));
    const r = nums(ref[dStart + i]!.slice(14));
    if (i === 3) within([g[0]!], [r[0]!], 150);
    else expect(g[0]).toBe(r[0]);
    within([g[1]!, g[2]!], [r[1]!, r[2]!], 0.02);
    within([g[3]!], [r[3]!], 1);
  }
});

test('Study 2 agrees with the paper', { timeout: 600_000 }, () => {
  const part = (text: string): string[] =>
    text.split('\n').slice(text.split('\n').findIndex((l) => l.startsWith('STUDY 2')));
  const got = part(run());
  const ref = part(read('./paper-study2.reference.txt'));
  const row = (lines: string[], prefix: string): number[] =>
    nums(lines.find((l) => l.trimStart().startsWith(prefix))!);
  expect(row(got, 'seeded groups')).toEqual(row(ref, 'seeded groups'));
  const rows: Array<[string, number, number]> = [
    ['distance score', 0.5, 1.0],
    ['cosine on raw', 1.5, 2.0],
    ['cosine on shifted', 1.5, 2.0],
  ];
  for (const [prefix, meanSd, tail] of rows) {
    const [gm, gs, g5, g95] = row(got, prefix);
    const [rm, rs, r5, r95] = row(ref, prefix);
    within([gm!, gs!], [rm!, rs!], meanSd);
    within([g5!, g95!], [r5!, r95!], tail);
  }
  within(row(got, 'rank agreement'), row(ref, 'rank agreement'), 0.02);
});

test('the last sweep condition equals sweep-20-seeds.csv', { timeout: 600_000 }, () => {
  const [header, ...rows] = read('./sweep-20-seeds.csv').trimEnd().split('\n');
  expect(header).toBe(SWEEP_HEADER);
  expect(rows).toHaveLength(SWEEP_SEEDS.length * NOISE_LEVELS.length * 6);
  expect(sweepRows(SWEEP_SEEDS.at(-1)!, NOISE_LEVELS[3])).toEqual(rows.slice(-6));
});
