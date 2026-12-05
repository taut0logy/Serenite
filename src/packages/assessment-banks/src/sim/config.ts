export const NOISE_LEVELS = [
  { label: 'Matched', sd: 0 },
  { label: 'Mild', sd: 0.3 },
  { label: 'Moderate', sd: 0.6 },
  { label: 'Severe', sd: 1 },
] as const;

// Domain order: depression, anxiety, trauma, sleep, social, selfWorth.
export const THETA_CORRELATION: readonly (readonly number[])[] = [
  [1.0, 0.6, 0.35, 0.45, 0.4, 0.55],
  [0.6, 1.0, 0.35, 0.45, 0.4, 0.4],
  [0.35, 0.35, 1.0, 0.3, 0.25, 0.3],
  [0.45, 0.45, 0.3, 1.0, 0.2, 0.25],
  [0.4, 0.4, 0.25, 0.2, 1.0, 0.45],
  [0.55, 0.4, 0.3, 0.25, 0.45, 1.0],
];

export const TRAUMA_EXPOSURE_RATE = 0.35;
export const DEFAULT_RESPONDENTS = 10_000;
export const DEFAULT_SEED = 20_260_830;
