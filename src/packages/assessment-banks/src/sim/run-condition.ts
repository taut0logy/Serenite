import { estimateTheta, mulberry32, nextItem, type Response } from '@serenite/cat-engine';
import { BANKS, DOMAINS, POLICY, type Domain } from '../index.js';
import { THETA_CORRELATION, TRAUMA_EXPOSURE_RATE } from './config.js';
import { cholesky, normalSampler, perturbBanks, sampleCategory } from './population.js';
import { mean, pearson, quantile, rmse, spearman } from './stats.js';

export interface DomainResult {
  domain: Domain;
  n: number;
  bias: number;
  rmse: number;
  median: number;
}

export interface ConditionResult {
  label: string;
  sd: number;
  bias: number;
  rmse: number;
  pearson: number;
  spearman: number;
  medianItemsPerDomain: number;
  medianItemsTotal: number;
  capRate: number;
  meanSeAtStop: number;
  maxExposure: number;
  adaptivePoolUsed: number;
  perDomain: DomainResult[];
  vectorsHat: number[][];
  vectorsTrue: number[][];
}

interface Column {
  truth: number[];
  hat: number[];
  items: number[];
}

export function runCondition(
  label: string,
  sd: number,
  respondents: number,
  seed: number,
): ConditionResult {
  const mainSeed = seed + Math.round(sd * 1000);
  const main = mulberry32(mainSeed);
  const normal = normalSampler(main);
  const select = mulberry32((mainSeed ^ 0x9e3779b9) >>> 0);
  const chol = cholesky(THETA_CORRELATION);
  const trueBanks = perturbBanks(BANKS, sd, normal);

  const cols = {} as Record<Domain, Column>;
  for (const d of DOMAINS) cols[d] = { truth: [], hat: [], items: [] };
  const ses: number[] = [];
  const itemsTotal: number[] = [];
  const exposure = new Map<string, number>();
  let capHits = 0;
  const vectorsHat: number[][] = [];
  const vectorsTrue: number[][] = [];

  for (let n = 0; n < respondents; n++) {
    const z = DOMAINS.map(() => normal());
    const theta = chol.map((row) => row.reduce((s, v, k) => s + v * z[k]!, 0));
    const exposed = main() < TRAUMA_EXPOSURE_RATE;
    let total = 0;
    const hatRow = DOMAINS.map(() => 0);

    DOMAINS.forEach((domain, di) => {
      if (domain === 'trauma' && !exposed) return;
      const bank = BANKS[domain];
      const truthById = new Map(trueBanks[domain].map((i) => [i.id, i]));
      const responses: Response[] = [];
      for (;;) {
        const item = nextItem(bank, responses, POLICY[domain], select);
        if (!item) break;
        const truth = truthById.get(item.id)!;
        const value = sampleCategory(theta[di]!, truth.a, truth.b, main);
        responses.push({ itemId: item.id, a: item.a, b: item.b, value });
        if (!item.forced) exposure.set(item.id, (exposure.get(item.id) ?? 0) + 1);
      }
      const est = estimateTheta(responses);
      const adaptive = responses.filter((r) => !bank.find((b) => b.id === r.itemId)!.forced).length;
      if (adaptive >= 8) capHits++;
      const col = cols[domain];
      hatRow[di] = est.theta;
      col.truth.push(theta[di]!);
      col.hat.push(est.theta);
      col.items.push(responses.length);
      ses.push(est.se);
      total += responses.length;
    });
    itemsTotal.push(total);
    vectorsHat.push(hatRow);
    vectorsTrue.push(theta);
  }

  const truth = DOMAINS.flatMap((d) => cols[d].truth);
  const hat = DOMAINS.flatMap((d) => cols[d].hat);
  const errs = hat.map((h, i) => h - truth[i]!);
  const sittings = truth.length;
  return {
    label,
    sd,
    bias: mean(errs),
    rmse: rmse(errs),
    pearson: pearson(hat, truth),
    spearman: spearman(hat, truth),
    medianItemsPerDomain: quantile(
      DOMAINS.flatMap((d) => cols[d].items),
      0.5,
    ),
    medianItemsTotal: quantile(itemsTotal, 0.5),
    capRate: capHits / sittings,
    meanSeAtStop: mean(ses),
    maxExposure: exposure.size ? Math.max(...exposure.values()) / respondents : 0,
    adaptivePoolUsed: exposure.size,
    perDomain: DOMAINS.map((d) => {
      const c = cols[d];
      const e = c.hat.map((h, i) => h - c.truth[i]!);
      return {
        domain: d,
        n: c.truth.length,
        bias: mean(e),
        rmse: rmse(e),
        median: quantile(c.items, 0.5),
      };
    }),
    vectorsHat,
    vectorsTrue,
  };
}
