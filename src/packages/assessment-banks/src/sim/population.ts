import { categoryProbabilities, type Rng } from '@serenite/cat-engine';
import { DOMAINS, type BankItem, type Domain } from '../index.js';

export function normalSampler(rng: Rng): () => number {
  let spare: number | null = null;
  return () => {
    if (spare !== null) {
      const v = spare;
      spare = null;
      return v;
    }
    let u: number;
    let v: number;
    let s: number;
    do {
      u = rng() * 2 - 1;
      v = rng() * 2 - 1;
      s = u * u + v * v;
    } while (s === 0 || s >= 1);
    const f = Math.sqrt((-2 * Math.log(s)) / s);
    spare = v * f;
    return u * f;
  };
}

export function cholesky(m: readonly (readonly number[])[]): number[][] {
  const n = m.length;
  const l = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let sum = 0;
      for (let k = 0; k < j; k++) sum += l[i]![k]! * l[j]![k]!;
      if (i === j) {
        const d = m[i]![i]! - sum;
        if (d <= 0) throw new Error('correlation matrix is not positive definite');
        l[i]![j] = Math.sqrt(d);
      } else {
        l[i]![j] = (m[i]![j]! - sum) / l[j]![j]!;
      }
    }
  }
  return l;
}

export function perturbBanks(
  banks: Record<Domain, readonly BankItem[]>,
  sd: number,
  normal: () => number,
): Record<Domain, readonly BankItem[]> {
  const out = {} as Record<Domain, readonly BankItem[]>;
  for (const d of DOMAINS) {
    out[d] =
      sd === 0
        ? banks[d]
        : banks[d].map((item) => ({
            ...item,
            b: item.b.map((t) => t + normal() * sd).sort((x, y) => x - y),
          }));
  }
  return out;
}

export function sampleCategory(theta: number, a: number, b: readonly number[], rng: Rng): number {
  const probs = categoryProbabilities(theta, a, b);
  let u = rng();
  for (let c = 0; c < probs.length; c++) {
    u -= probs[c]!;
    if (u <= 0) return c;
  }
  return probs.length - 1;
}
