import type { Item, StopPolicy } from '@serenite/cat-engine';
import { DOMAINS, type Domain } from './domains.js';
import { DOMAIN_SCALE } from './scales.js';

export const PARAMETER_SET_ID = 'ps-2026-08-provisional-1';

export interface BankItem extends Item {
  domain: Domain;
  text: string;
  scaleId: string;
  provenance: 'OWN' | 'PHQ9' | 'GAD7' | 'PCPTSD5';
  safety: boolean;
}

export type BankRow = readonly [
  id: string,
  text: string,
  tag: string,
  center: number,
  categories: number,
  provenance?: BankItem['provenance'],
  safety?: boolean,
];

const round2 = (x: number): number => Math.round(x * 100) / 100;

export function thresholds(center: number, categories: number): number[] {
  const half = (categories - 2) / 2;
  return Array.from({ length: categories - 1 }, (_, i) => round2(center + (i - half) * 0.9));
}

export function buildBank(domain: Domain, rows: readonly BankRow[]): readonly BankItem[] {
  return rows.map(([id, text, tag, center, categories, provenance = 'OWN', safety = false]) => {
    return {
      id,
      a: 2.0,
      b: thresholds(center, categories),
      tag,
      forced: provenance !== 'OWN' || safety,
      domain,
      text,
      scaleId: DOMAIN_SCALE[domain],
      provenance,
      safety,
    };
  });
}

const strict = (targetSe: number): StopPolicy => ({ targetSe, minItems: 4, maxItems: 8 });

export const POLICY: Record<Domain, StopPolicy> = Object.fromEntries(
  DOMAINS.map((d) => [d, strict(d === 'depression' || d === 'anxiety' ? 0.32 : 0.45)]),
) as Record<Domain, StopPolicy>;
