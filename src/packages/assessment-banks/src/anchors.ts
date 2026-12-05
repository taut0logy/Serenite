import type { Response } from '@serenite/cat-engine';
import { BANKS } from './banks/index.js';
import type { Domain } from './domains.js';
import type { AnchorScores } from './outcome.js';
import type { BankItem } from './parameter-set.js';

export function anchorScores(
  responses: Partial<Record<Domain, Response[]>>,
  traumaExposed: boolean,
): AnchorScores {
  const sum = (domain: Domain, provenance: BankItem['provenance']): number => {
    const ids = new Set(BANKS[domain].filter((i) => i.provenance === provenance).map((i) => i.id));
    return (responses[domain] ?? []).reduce((s, r) => s + (ids.has(r.itemId) ? r.value : 0), 0);
  };
  const item9 = BANKS.depression.find((i) => i.safety)!;
  return {
    phq9Raw: sum('depression', 'PHQ9'),
    gad7Raw: sum('anxiety', 'GAD7'),
    pcptsd5Raw: traumaExposed ? sum('trauma', 'PCPTSD5') : null,
    phq9Item9: (responses.depression ?? []).find((r) => r.itemId === item9.id)?.value ?? 0,
  };
}
