import type { Domain } from './domains.js';

export interface ScaleOption {
  value: number;
  label: string;
}
export interface Scale {
  id: string;
  options: readonly ScaleOption[];
}

const scale = (id: string, labels: readonly string[]): Scale => ({
  id,
  options: labels.map((label, value) => ({ value, label })),
});

export const SCALES: Record<string, Scale> = Object.fromEntries(
  [
    scale('frequency4', [
      'Not at all',
      'Several days',
      'More than half the days',
      'Nearly every day',
    ]),
    scale('yesNo', ['No', 'Yes']),
    scale('severity4', [
      'Not a problem',
      'A mild problem',
      'A moderate problem',
      'A severe problem',
    ]),
    scale('frequencyGeneral4', ['Never', 'Rarely', 'Often', 'Almost always']),
    scale('agreement4', ['Strongly disagree', 'Disagree', 'Agree', 'Strongly agree']),
  ].map((s) => [s.id, s]),
);

export const DOMAIN_SCALE: Record<Domain, string> = {
  depression: 'frequency4',
  anxiety: 'frequency4',
  trauma: 'yesNo',
  sleep: 'severity4',
  social: 'frequencyGeneral4',
  selfWorth: 'agreement4',
};
