import { mulberry32, nextItem, type Response } from '@serenite/cat-engine';
import { BANKS } from './banks/index.js';
import { DOMAINS, PRIORITIES, type Domain, type Priority } from './domains.js';
import { POLICY, type BankItem } from './parameter-set.js';

export type HistoryEntry =
  { kind: 'item'; domain: Domain } | { kind: 'traumaGate' } | { kind: 'priorities' };

export interface Session {
  seed: number;
  responses: Partial<Record<Domain, Response[]>>;
  traumaAnswered: boolean;
  traumaExposed: boolean;
  priorities: Priority[] | null;
  history: HistoryEntry[];
  riskDetected: boolean;
}

export type Step =
  | { type: 'traumaGate' }
  | { type: 'item'; domain: Domain; item: BankItem }
  | { type: 'priorities' }
  | { type: 'done' };

export const createSession = (seed: number): Session => ({
  seed,
  responses: {},
  traumaAnswered: false,
  traumaExposed: false,
  priorities: null,
  history: [],
  riskDetected: false,
});

const mix = (seed: number, domainIndex: number, answered: number): number =>
  (seed ^ Math.imul(domainIndex + 1, 0x9e3779b1) ^ Math.imul(answered + 1, 0x85ebca6b)) >>> 0;

export function nextStep(session: Session): Step {
  for (const [index, domain] of DOMAINS.entries()) {
    if (domain === 'trauma') {
      if (!session.traumaAnswered) return { type: 'traumaGate' };
      if (!session.traumaExposed) continue;
    }
    const responses = session.responses[domain] ?? [];
    const rng = mulberry32(mix(session.seed, index, responses.length));
    const item = nextItem(BANKS[domain], responses, POLICY[domain], rng);
    if (item) return { type: 'item', domain, item: item as BankItem };
  }
  return session.priorities ? { type: 'done' } : { type: 'priorities' };
}

export function recordResponse(
  session: Session,
  domain: Domain,
  itemId: string,
  value: number,
  responseTimeMs?: number,
): Session {
  const item = BANKS[domain].find((i) => i.id === itemId);
  if (!item) throw new RangeError(`item ${itemId} is not in ${domain}`);
  const existing = session.responses[domain] ?? [];
  if (existing.some((r) => r.itemId === itemId))
    throw new RangeError(`item ${itemId} already answered`);
  if (!Number.isInteger(value) || value < 0 || value > item.b.length) {
    throw new RangeError(`value ${value} out of range for ${itemId}`);
  }
  const response: Response = {
    itemId,
    a: item.a,
    b: item.b,
    value,
    ...(responseTimeMs === undefined ? {} : { responseTimeMs }),
  };
  return {
    ...session,
    responses: { ...session.responses, [domain]: [...existing, response] },
    history: [...session.history, { kind: 'item', domain }],
  };
}

export const recordTraumaGate = (session: Session, exposed: boolean): Session => ({
  ...session,
  traumaAnswered: true,
  traumaExposed: exposed,
  history: [...session.history, { kind: 'traumaGate' }],
});

export function recordPriorities(session: Session, ranking: readonly Priority[]): Session {
  if (ranking.length !== PRIORITIES.length || !PRIORITIES.every((p) => ranking.includes(p))) {
    throw new RangeError('priorities must be a permutation of the five');
  }
  return {
    ...session,
    priorities: [...ranking],
    history: [...session.history, { kind: 'priorities' }],
  };
}

export const recordRiskDisclosure = (session: Session): Session =>
  session.riskDetected ? session : { ...session, riskDetected: true };

export function undoLast(session: Session): Session {
  const last = session.history.at(-1);
  if (!last) return session;
  const history = session.history.slice(0, -1);
  if (last.kind === 'priorities') return { ...session, priorities: null, history };
  if (last.kind === 'traumaGate')
    return { ...session, traumaAnswered: false, traumaExposed: false, history };
  const rest = (session.responses[last.domain] ?? []).slice(0, -1);
  return { ...session, responses: { ...session.responses, [last.domain]: rest }, history };
}

export const isSafetyAnswer = (item: BankItem, value: number): boolean => item.safety && value > 0;
