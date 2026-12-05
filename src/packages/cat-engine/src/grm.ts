import type { Estimate, Response } from './types.js';

const GRID_SIZE = 40;
const GRID = Array.from({ length: GRID_SIZE }, (_, i) => -4 + (i * 8) / (GRID_SIZE - 1));

const cumulative = (theta: number, a: number, b: readonly number[]): number[] => [
  1,
  ...b.map((bc) => 1 / (1 + Math.exp(-a * (theta - bc)))),
  0,
];

export function categoryProbabilities(theta: number, a: number, b: readonly number[]): number[] {
  const star = cumulative(theta, a, b);
  return star.slice(1).map((upper, k) => star[k]! - upper);
}

export function itemInformation(theta: number, a: number, b: readonly number[]): number {
  const star = cumulative(theta, a, b);
  let total = 0;
  for (let k = 0; k <= b.length; k++) {
    const hi = star[k]!;
    const lo = star[k + 1]!;
    const p = hi - lo;
    if (p <= Number.EPSILON) continue;
    total += (hi * (1 - hi) - lo * (1 - lo)) ** 2 / p;
  }
  return a * a * total;
}

export function estimateTheta(responses: readonly Response[]): Estimate {
  let mass = 0;
  let sum = 0;
  const weights = GRID.map((theta) => {
    let w = Math.exp((-theta * theta) / 2);
    for (const r of responses) w *= categoryProbabilities(theta, r.a, r.b)[r.value] ?? 0;
    mass += w;
    sum += w * theta;
    return w;
  });
  if (!(mass > 0)) return { theta: 0, se: 1 };
  const theta = sum / mass;
  const variance = GRID.reduce((acc, t, i) => acc + weights[i]! * (t - theta) ** 2, 0) / mass;
  return { theta, se: Math.sqrt(variance) };
}
