import type { SaveState } from './assessment-machine';

export const DEBOUNCE_MS = 1000;
const MAX_BACKOFF_MS = 30_000;

export type Halt = 'conflict' | 'unauthorized' | 'submitted';

export interface SyncState {
  version: number;
  dirty: boolean;
  inFlight: boolean;
  failures: number;
  halted: Halt | null;
}

export type SyncEvent =
  | { type: 'changed' }
  | { type: 'due' }
  | { type: 'saved'; version: number }
  | { type: 'failed'; status?: number; code?: string };

export type SyncEffect =
  { type: 'wait'; ms: number } | { type: 'save'; expectedVersion: number } | null;

export const syncAt = (version: number): SyncState => ({
  version,
  dirty: false,
  inFlight: false,
  failures: 0,
  halted: null,
});

export const backoff = (failures: number) =>
  Math.min(DEBOUNCE_MS * 2 ** Math.max(failures - 1, 0), MAX_BACKOFF_MS);

const haltOf = (status?: number, code?: string): Halt | null => {
  if (status === 401) return 'unauthorized';
  if (status !== 409) return null;
  return code === 'assessment.already_submitted' ? 'submitted' : 'conflict';
};

export function syncStep(state: SyncState, event: SyncEvent): [SyncState, SyncEffect] {
  if (state.halted) return [state, null];
  switch (event.type) {
    case 'changed':
      return [{ ...state, dirty: true }, state.inFlight ? null : { type: 'wait', ms: DEBOUNCE_MS }];
    case 'due':
      return state.dirty && !state.inFlight
        ? [
            { ...state, dirty: false, inFlight: true },
            { type: 'save', expectedVersion: state.version },
          ]
        : [state, null];
    case 'saved': {
      const next = { ...state, version: event.version, inFlight: false, failures: 0 };
      return [next, state.dirty ? { type: 'wait', ms: 0 } : null];
    }
    case 'failed': {
      const halted = haltOf(event.status, event.code);
      if (halted) return [{ ...state, inFlight: false, halted }, null];
      const failures = state.failures + 1;
      return [
        { ...state, inFlight: false, dirty: true, failures },
        { type: 'wait', ms: backoff(failures) },
      ];
    }
  }
}

export const isIdle = (s: SyncState) => !s.dirty && !s.inFlight;

export function saveStateOf(s: SyncState): SaveState {
  if (s.failures > 0) return 'unsaved';
  return isIdle(s) ? 'saved' : 'saving';
}
