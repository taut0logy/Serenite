import { DEFAULT_RESPONDENTS, DEFAULT_SEED, type NOISE_LEVELS } from './config.js';
import { runCondition } from './run-condition.js';

export const SWEEP_HEADER = 'seed,noise_sd,domain,respondents,bias,rmse,median_items';
export const SWEEP_SEEDS = Array.from({ length: 20 }, (_, i) => DEFAULT_SEED + i * 10_007);

export const sweepRows = (seed: number, { label, sd }: (typeof NOISE_LEVELS)[number]): string[] =>
  runCondition(label, sd, DEFAULT_RESPONDENTS, seed).perDomain.map((d) =>
    [seed, sd, d.domain, d.n, d.bias.toFixed(4), d.rmse.toFixed(4), d.median].join(','),
  );
