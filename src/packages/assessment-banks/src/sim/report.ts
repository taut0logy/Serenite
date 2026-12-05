import { BANKS, DOMAINS, PARAMETER_SET_ID } from '../index.js';
import { NOISE_LEVELS, THETA_CORRELATION, TRAUMA_EXPOSURE_RATE } from './config.js';
import { runCondition, type ConditionResult } from './run-condition.js';

const f = (x: number, n = 2): string => (x >= 0 ? ' ' : '') + x.toFixed(n);

function table(results: readonly ConditionResult[]): string[] {
  return results.map(
    (r) =>
      `${r.label.padEnd(10)} ${r.sd.toFixed(1)}    ${f(r.bias)}   ${r.rmse.toFixed(2)}    ` +
      `${r.pearson.toFixed(2)}      ${r.spearman.toFixed(2)}      ${r.medianItemsPerDomain.toFixed(1).padStart(4)}` +
      `        ${(r.capRate * 100).toFixed(1).padStart(4)}  ${r.meanSeAtStop.toFixed(2)}`,
  );
}

function latex(results: readonly ConditionResult[]): string[] {
  return results.map(
    (r) =>
      `${r.label} & ${r.sd.toFixed(1)} & $${r.bias >= 0 ? '' : '-'}${Math.abs(r.bias).toFixed(2)}$ ` +
      `& ${r.rmse.toFixed(2)} & ${r.pearson.toFixed(2)} & ${r.spearman.toFixed(2)} \\\\`,
  );
}

export function runSimulation(opts: { respondents: number; seed: number }): string {
  const results = NOISE_LEVELS.map((n) => runCondition(n.label, n.sd, opts.respondents, opts.seed));
  const matched = results[0]!;
  const bankSize = DOMAINS.reduce((s, d) => s + BANKS[d].length, 0);
  const adaptive = DOMAINS.reduce((s, d) => s + BANKS[d].filter((i) => !i.forced).length, 0);
  const lines = [
    'Serenite adaptive assessment simulation',
    '='.repeat(78),
    `parameter set     ${PARAMETER_SET_ID}`,
    `respondents       ${opts.respondents.toLocaleString('en-US')} per condition`,
    `rng seed          ${opts.seed} (mulberry32, deterministic)`,
    `trauma exposure   ${(TRAUMA_EXPOSURE_RATE * 100).toFixed(0)}%`,
    `theta correlation ${THETA_CORRELATION[0]!.join(', ')} (row 1 of 6)`,
    `bank size         ${bankSize} items`,
    '',
    'STUDY 1  Trait recovery under parameter misspecification',
    '-'.repeat(78),
    'Condition  Noise    Bias    RMSE   Pearson  Spearman  MedItems/dom  Cap%   SE',
    ...table(results),
    '',
    'LaTeX rows for Table 3:',
    ...latex(results),
    '',
    `Median items per SITTING (all domains): ${matched.medianItemsTotal.toFixed(0)}`,
    `Max exposure, adaptive items only:      ${matched.maxExposure.toFixed(3)}`,
    `Distinct adaptive items ever used:      ${matched.adaptivePoolUsed} of ${adaptive}`,
    '',
    'Per domain, matched condition:',
    '  domain        n        bias    rmse   median items',
    ...matched.perDomain.map(
      (d) =>
        `  ${d.domain.padEnd(12)} ${String(d.n).padStart(6)}   ${f(d.bias)}    ${d.rmse.toFixed(2)}   ${d.median.toFixed(1)}`,
    ),
    '',
  ];
  return lines.join('\n') + '\n';
}
