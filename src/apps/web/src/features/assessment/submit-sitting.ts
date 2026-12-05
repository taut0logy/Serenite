import { toSubmission, type Domain, type Session } from '@serenite/assessment-banks';
import { encryptJson, type Bytes } from '@serenite/crypto';
import { responsesContext, type Pending } from './context';
import { isAlreadySubmitted } from './problem-message';

// Item answers in the order given, from the per-domain lists and the history.
export function answeredSequence(session: Session) {
  const queues = new Map<Domain, number>();
  return session.history.flatMap((entry) => {
    if (entry.kind !== 'item') return [];
    const index = queues.get(entry.domain) ?? 0;
    queues.set(entry.domain, index + 1);
    const r = session.responses[entry.domain]?.[index];
    return r
      ? [{ domain: entry.domain, itemId: r.itemId, value: r.value, ms: r.responseTimeMs }]
      : [];
  });
}

export async function buildPending(
  key: Bytes,
  userId: string,
  sittingId: string,
  session: Session,
): Promise<Pending> {
  const blob = await encryptJson(
    key,
    {
      answers: answeredSequence(session),
      traumaExposed: session.traumaExposed,
      priorities: session.priorities,
    },
    responsesContext(userId, sittingId),
  );
  return {
    submissionKey: crypto.randomUUID(),
    body: { sittingId, ...toSubmission(session), responses: blob },
  };
}

export type SubmitResult =
  { kind: 'done'; riskEscalated: boolean | null } | { kind: 'failed'; error: unknown };

export interface SubmitDeps {
  persist: (pending: Pending) => Promise<void>;
  post: (pending: Pending) => Promise<{ riskEscalated: boolean }>;
}

// The pending body is saved before the first attempt so every retry sends the same key and bytes.
export async function runSubmit(pending: Pending, deps: SubmitDeps): Promise<SubmitResult> {
  try {
    await deps.persist(pending);
    return { kind: 'done', riskEscalated: (await deps.post(pending)).riskEscalated };
  } catch (error) {
    return isAlreadySubmitted(error)
      ? { kind: 'done', riskEscalated: null }
      : { kind: 'failed', error };
  }
}
