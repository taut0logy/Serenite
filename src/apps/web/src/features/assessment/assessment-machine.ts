import {
  deriveOutcome,
  isSafetyAnswer,
  nextStep,
  recordPriorities,
  recordResponse,
  recordRiskDisclosure,
  recordTraumaGate,
  toSubmission,
  undoLast,
  type Priority,
  type Session,
} from '@serenite/assessment-banks';
import type { Draft, Pending } from './context';

export type Phase =
  'loading' | 'entry' | 'resume' | 'running' | 'finishing' | 'submitting' | 'done';
export type SaveState = 'saved' | 'saving' | 'unsaved';

export interface State {
  phase: Phase;
  sittingId: string | null;
  session: Session | null;
  pending: Pending | null;
  offered: Draft | null;
  crisisOpen: boolean;
  saveState: SaveState;
  unclear: boolean;
  submitFailed: boolean;
  riskEscalated: boolean;
  conflict: boolean;
}

export type Action =
  | { type: 'loaded'; draft: Draft | null }
  | { type: 'start'; sittingId: string; session: Session }
  | { type: 'resume' }
  | { type: 'discard' }
  | { type: 'answer'; value: number; ms?: number }
  | { type: 'answerFreeText'; itemId: string; optionIndex: number | null; ms?: number }
  | { type: 'disclose' }
  | { type: 'gate'; exposed: boolean }
  | { type: 'rank'; ranking: readonly Priority[] }
  | { type: 'undo' }
  | { type: 'acknowledgeCrisis' }
  | { type: 'submitStarted'; pending: Pending }
  | { type: 'submitFailed'; dropPending?: boolean }
  | { type: 'submitted'; riskEscalated: boolean }
  | { type: 'saveState'; saveState: SaveState }
  | { type: 'conflict' };

// Server rules decide escalation; a sitting still in progress falls back to the latch.
export function localEscalation(session: Session): boolean {
  try {
    const { anchors, freeTextRiskDetected } = toSubmission(session);
    return deriveOutcome(anchors, freeTextRiskDetected).riskEscalated;
  } catch {
    return session.riskDetected;
  }
}

export const submittedElsewhere = (state: State): Action => ({
  type: 'submitted',
  riskEscalated: state.session ? localEscalation(state.session) : false,
});

export const initialState: State = {
  phase: 'loading',
  sittingId: null,
  session: null,
  pending: null,
  offered: null,
  crisisOpen: false,
  saveState: 'saved',
  unclear: false,
  submitFailed: false,
  riskEscalated: false,
  conflict: false,
};

const phaseOf = (session: Session): Phase =>
  nextStep(session).type === 'done' ? 'finishing' : 'running';

const withSession = (state: State, session: Session, extra: Partial<State> = {}): State => ({
  ...state,
  session,
  phase: phaseOf(session),
  unclear: false,
  ...extra,
});

const active = (state: State) =>
  (state.phase === 'running' || state.phase === 'finishing') && state.session !== null;

export function reduce(state: State, action: Action): State {
  switch (action.type) {
    case 'loaded':
      return action.draft
        ? { ...state, phase: 'resume', offered: action.draft, conflict: false }
        : { ...state, phase: 'entry', offered: null, conflict: false };
    case 'start':
      return {
        ...initialState,
        phase: 'running',
        sittingId: action.sittingId,
        session: action.session,
      };
    case 'resume': {
      const draft = state.offered;
      if (!draft) return state;
      return {
        ...initialState,
        phase: phaseOf(draft.session),
        crisisOpen: draft.session.riskDetected,
        sittingId: draft.sittingId,
        session: draft.session,
        pending: draft.pending,
      };
    }
    case 'discard':
      return { ...state, phase: 'entry', offered: null };
    case 'saveState':
      return { ...state, saveState: action.saveState };
    case 'conflict':
      return { ...state, conflict: true };
    case 'disclose':
      return state.session
        ? { ...state, session: recordRiskDisclosure(state.session), crisisOpen: true }
        : state;
    case 'acknowledgeCrisis':
      return { ...state, crisisOpen: false };
    case 'submitStarted':
      return { ...state, phase: 'submitting', pending: action.pending, submitFailed: false };
    case 'submitFailed':
      return {
        ...state,
        phase: 'finishing',
        submitFailed: true,
        pending: action.dropPending ? null : state.pending,
      };
    case 'submitted':
      return {
        ...state,
        phase: 'done',
        submitFailed: false,
        riskEscalated: action.riskEscalated,
        crisisOpen: action.riskEscalated,
      };
    default:
      return !active(state) ? state : reduceSitting(state, action);
  }
}

function reduceSitting(state: State, action: Action): State {
  if (state.crisisOpen && action.type !== 'answerFreeText') return state;
  const session = state.session as Session;
  const step = nextStep(session);
  switch (action.type) {
    case 'answer':
      if (step.type !== 'item') return state;
      return answered(state, step.domain, step.item, action.value, action.ms);
    case 'answerFreeText':
      if (step.type !== 'item' || step.item.id !== action.itemId) return state;
      return action.optionIndex === null
        ? { ...state, unclear: true }
        : answered(state, step.domain, step.item, action.optionIndex, action.ms);
    case 'gate':
      return step.type === 'traumaGate'
        ? withSession(state, recordTraumaGate(session, action.exposed))
        : state;
    case 'rank':
      return step.type === 'priorities'
        ? withSession(state, recordPriorities(session, action.ranking))
        : state;
    case 'undo':
      return withSession(state, undoLast(session), { pending: null, submitFailed: false });
    default:
      return state;
  }
}

function answered(
  state: State,
  domain: Parameters<typeof recordResponse>[1],
  item: Parameters<typeof isSafetyAnswer>[0],
  value: number,
  ms?: number,
): State {
  const session = recordResponse(state.session as Session, domain, item.id, value, ms);
  return isSafetyAnswer(item, value)
    ? withSession(state, recordRiskDisclosure(session), { crisisOpen: true })
    : withSession(state, session);
}
