import data from './resources.json' with { type: 'json' };

export type CrisisKind = 'emergency' | 'crisis' | 'health';

export interface CrisisResource {
  id: string;
  name: string;
  kind: CrisisKind;
  number: string;
  hours: string;
  alwaysOpen: boolean;
  purpose: string;
  source: string;
}

const ORDER: readonly CrisisKind[] = ['emergency', 'crisis', 'health'];

export const CRISIS_REGION: string = data.region;
export const CRISIS_VERIFIED_ON: string = data.verifiedOn;

export const CRISIS_RESOURCES: readonly CrisisResource[] = [
  ...(data.resources as CrisisResource[]),
].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));

export const dialable = (number: string): string => number.replace(/(?!^\+)[^\d]/g, '');

const RISK = data.riskPatterns.map((p) => new RegExp(p, 'i'));

export const detectRisk = (text: string): boolean => {
  const t = text.normalize('NFC').replace(/[‘’]/g, "'");
  return RISK.some((r) => r.test(t));
};
