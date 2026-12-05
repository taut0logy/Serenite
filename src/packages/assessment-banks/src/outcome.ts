export type Band = 'MINIMAL' | 'MILD' | 'MODERATE' | 'SEVERE';

export interface AnchorScores {
  phq9Raw: number;
  gad7Raw: number;
  pcptsd5Raw: number | null;
  phq9Item9: number;
}

export interface Outcome {
  overallSeverity: Band;
  riskFlag: boolean;
  riskEscalated: boolean;
  riskReason: 'direct' | 'combination' | null;
}

export class InvalidAnchorsError extends Error {
  constructor(field: string) {
    super(`invalid anchor score: ${field}`);
    this.name = 'InvalidAnchorsError';
  }
}

const ORDER: readonly Band[] = ['MINIMAL', 'MILD', 'MODERATE', 'SEVERE'];

const bandOf = (raw: number, cuts: readonly number[]): number =>
  cuts.filter((c) => raw >= c).length;

const inRange = (v: number, max: number): boolean => Number.isInteger(v) && v >= 0 && v <= max;

export function deriveOutcome(scores: AnchorScores, freeTextRiskDetected: boolean): Outcome {
  const { phq9Raw, gad7Raw, pcptsd5Raw, phq9Item9 } = scores;
  if (!inRange(phq9Raw, 27)) throw new InvalidAnchorsError('phq9Raw');
  if (!inRange(gad7Raw, 21)) throw new InvalidAnchorsError('gad7Raw');
  if (pcptsd5Raw !== null && !inRange(pcptsd5Raw, 5)) throw new InvalidAnchorsError('pcptsd5Raw');
  if (!inRange(phq9Item9, 3) || phq9Item9 > phq9Raw) throw new InvalidAnchorsError('phq9Item9');

  const level = Math.max(bandOf(phq9Raw, [5, 10, 15]), bandOf(gad7Raw, [5, 10, 15]));
  const direct = phq9Item9 > 0 || freeTextRiskDetected;
  const combination = (pcptsd5Raw ?? 0) >= 4 && phq9Raw >= 15;
  return {
    overallSeverity: ORDER[level]!,
    riskFlag: direct,
    riskEscalated: direct || combination,
    riskReason: direct ? 'direct' : combination ? 'combination' : null,
  };
}
