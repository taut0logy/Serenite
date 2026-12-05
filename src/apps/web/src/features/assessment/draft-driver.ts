import type { SaveState } from './assessment-machine';
import type { Draft } from './context';
import {
  isIdle,
  saveStateOf,
  syncAt,
  syncStep,
  type Halt,
  type SyncEvent,
  type SyncState,
} from './draft-sync';

export interface DriverIo {
  save: (draft: Draft, expectedVersion: number) => Promise<number>;
  onState: (state: SaveState) => void;
  onHalt: (halt: Halt, error: unknown) => void;
}

interface Waiter {
  resolve: () => void;
  reject: (error: unknown) => void;
}

const failure = (error: unknown) => {
  const { status, code } = (error ?? {}) as { status?: number; code?: string };
  return { type: 'failed', ...(status ? { status } : {}), ...(code ? { code } : {}) } as const;
};

// Runs the pure sync machine: timers, the one save in flight, and flush waiters.
export function createDraftDriver(io: DriverIo) {
  let state: SyncState = syncAt(0);
  let latest: Draft | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let waiters: Waiter[] = [];

  const release = (error?: unknown) => {
    const list = waiters;
    waiters = [];
    for (const w of list) {
      if (error === undefined) w.resolve();
      else w.reject(error);
    }
  };

  function drive(event: SyncEvent, error?: unknown) {
    const before = state;
    const [next, effect] = syncStep(state, event);
    state = next;
    io.onState(next.halted ? 'saved' : saveStateOf(next));
    if (next.halted && !before.halted) {
      release(error ?? new Error(next.halted));
      io.onHalt(next.halted, error);
    } else if (event.type === 'failed') release(error ?? new Error('save failed'));
    else if (isIdle(next)) release();
    if (effect?.type === 'wait') {
      clearTimeout(timer);
      timer = setTimeout(() => drive({ type: 'due' }), effect.ms);
    } else if (effect?.type === 'save' && latest) {
      io.save(latest, effect.expectedVersion).then(
        (version) => drive({ type: 'saved', version }),
        (e: unknown) => drive(failure(e), e),
      );
    }
  }

  return {
    reset(version: number) {
      clearTimeout(timer);
      state = syncAt(version);
      latest = null;
      io.onState('saved');
    },
    update(draft: Draft) {
      latest = draft;
      drive({ type: 'changed' });
    },
    flush: () =>
      new Promise<void>((resolve, reject) => {
        if (state.halted) return reject(new Error(state.halted));
        waiters.push({ resolve, reject });
        clearTimeout(timer);
        drive({ type: 'due' });
      }),
    stop() {
      clearTimeout(timer);
      state = { ...state, halted: 'submitted' };
    },
  };
}
