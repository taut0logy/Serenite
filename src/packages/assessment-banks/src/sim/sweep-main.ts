import { NOISE_LEVELS } from './config.js';
import { SWEEP_HEADER, SWEEP_SEEDS, sweepRows } from './sweep.js';

console.log(SWEEP_HEADER);
for (const seed of SWEEP_SEEDS)
  for (const level of NOISE_LEVELS) console.log(sweepRows(seed, level).join('\n'));
