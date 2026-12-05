import { expect, test } from 'vitest';
import {
  DEBOUNCE_MS,
  backoff,
  saveStateOf,
  syncAt,
  syncStep,
  type SyncEvent,
  type SyncState,
} from '../src/features/assessment/draft-sync';

const feed = (state: SyncState, ...events: SyncEvent[]) =>
  events.reduce<[SyncState, ReturnType<typeof syncStep>[1][]]>(
    ([s, effects], e) => {
      const [next, effect] = syncStep(s, e);
      return [next, [...effects, effect]];
    },
    [state, []],
  );

test('a change waits one debounce, then saves with the current version', () => {
  const [state, effects] = feed(syncAt(3), { type: 'changed' }, { type: 'due' });
  expect(effects).toEqual([
    { type: 'wait', ms: DEBOUNCE_MS },
    { type: 'save', expectedVersion: 3 },
  ]);
  expect(state.inFlight).toBe(true);
});

test('only one save is in flight; changes during it save again after it lands, with the new version', () => {
  const [mid, effects] = feed(
    syncAt(0),
    { type: 'changed' },
    { type: 'due' },
    { type: 'changed' },
    { type: 'due' },
  );
  expect(effects.filter((e) => e?.type === 'save')).toHaveLength(1);
  const [after, next] = syncStep(mid, { type: 'saved', version: 1 });
  expect(next).toEqual({ type: 'wait', ms: 0 });
  expect(syncStep(after, { type: 'due' })[1]).toEqual({ type: 'save', expectedVersion: 1 });
});

test('failures back off, keep the data dirty and report unsaved until a save lands', () => {
  const [failed, effect] = syncStep(
    syncStep(syncStep(syncAt(0), { type: 'changed' })[0], { type: 'due' })[0],
    {
      type: 'failed',
      status: 503,
    },
  );
  expect(effect).toEqual({ type: 'wait', ms: backoff(1) });
  expect(saveStateOf(failed)).toBe('unsaved');
  expect([1, 2, 3, 4, 5, 9].map(backoff)).toEqual([1000, 2000, 4000, 8000, 16000, 30000]);
  const [retry] = syncStep(failed, { type: 'due' });
  expect(syncStep(retry, { type: 'saved', version: 4 })[0]).toMatchObject({
    version: 4,
    failures: 0,
    dirty: false,
  });
  expect(saveStateOf(syncStep(retry, { type: 'saved', version: 4 })[0])).toBe('saved');
});

test.each([
  [409, 'assessment.draft_conflict', 'conflict'],
  [409, 'assessment.already_submitted', 'submitted'],
  [401, 'auth.missing_token', 'unauthorized'],
] as const)('%s %s halts as %s and stops saving', (status, code, halted) => {
  const saving = syncStep(syncStep(syncAt(0), { type: 'changed' })[0], { type: 'due' })[0];
  const [state, effect] = syncStep(saving, { type: 'failed', status, code });
  expect(state.halted).toBe(halted);
  expect(effect).toBeNull();
  expect(syncStep(state, { type: 'changed' })[1]).toBeNull();
});
