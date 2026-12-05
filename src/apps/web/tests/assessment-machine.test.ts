import {
  createSession,
  BANKS,
  nextStep,
  toSubmission,
  PRIORITIES,
  type Session,
} from '@serenite/assessment-banks';
import { expect, test } from 'vitest';
import {
  initialState,
  localEscalation,
  reduce,
  submittedElsewhere,
  type Action,
  type State,
} from '../src/features/assessment/assessment-machine';
import type { Draft } from '../src/features/assessment/context';
import { checkDraft } from '../src/features/assessment/draft-codec';
import { canStartOver, rejectsBody } from '../src/features/assessment/problem-message';
import { answerFreeText } from '../src/features/assessment/free-text';

const run = (state: State, ...actions: Action[]) => actions.reduce(reduce, state);
const started = () =>
  run(initialState, { type: 'start', sittingId: 's1', session: createSession(7) });

// Answers 0 (and "no" to the trauma gate) until the predicate holds or the sitting is finished.
function advance(state: State, until: (s: State) => boolean = () => false): State {
  for (let i = 0; i < 200 && !until(state) && state.phase === 'running'; i++) {
    const step = nextStep(state.session as Session);
    if (step.type === 'item') state = reduce(state, { type: 'answer', value: 0 });
    else if (step.type === 'traumaGate') state = reduce(state, { type: 'gate', exposed: false });
    else state = reduce(state, { type: 'rank', ranking: PRIORITIES });
  }
  return state;
}

const atSafetyItem = (s: State) => {
  const step = nextStep(s.session as Session);
  return step.type === 'item' && step.item.safety;
};

test('answering a safety item above zero opens the crisis panel and latches', () => {
  const at = advance(started(), atSafetyItem);
  expect(at.crisisOpen).toBe(false);
  const next = reduce(at, { type: 'answer', value: 1 });
  expect(next.crisisOpen).toBe(true);
  expect(next.session?.riskDetected).toBe(true);
});

test('crisis cannot be closed except by acknowledge; stays latched after undo', () => {
  const open = reduce(advance(started(), atSafetyItem), { type: 'answer', value: 2 });
  const blocked = run(
    open,
    { type: 'answer', value: 0 },
    { type: 'undo' },
    { type: 'gate', exposed: true },
  );
  expect(blocked).toBe(open);
  const acked = reduce(open, { type: 'acknowledgeCrisis' });
  expect(acked.crisisOpen).toBe(false);
  const undone = reduce(acked, { type: 'undo' });
  expect(undone.session?.riskDetected).toBe(true);
  expect(undone.crisisOpen).toBe(false);
});

test('resume restores the same next item as before the interruption', () => {
  let s = started();
  for (let i = 0; i < 6; i++) s = reduce(s, { type: 'answer', value: i % 2 });
  const before = nextStep(s.session as Session);
  const draft = JSON.parse(
    JSON.stringify({ sittingId: 's1', session: s.session, pending: null }),
  ) as Draft;
  const resumed = run(initialState, { type: 'loaded', draft }, { type: 'resume' });
  expect(resumed.phase).toBe('running');
  expect(nextStep(resumed.session as Session)).toEqual(before);
});

test('free text: unclear re-asks the item, a classified answer is recorded, a stale item is ignored', () => {
  const s = started();
  const step = nextStep(s.session as Session);
  const id = step.type === 'item' ? step.item.id : '';
  const unclear = reduce(s, { type: 'answerFreeText', itemId: id, optionIndex: null });
  expect(unclear.unclear).toBe(true);
  expect(unclear.session).toBe(s.session);
  expect(reduce(s, { type: 'answerFreeText', itemId: 'other', optionIndex: 1 })).toBe(s);
  const done = reduce(unclear, { type: 'answerFreeText', itemId: id, optionIndex: 1 });
  expect(done.unclear).toBe(false);
  expect(nextStep(done.session as Session)).not.toEqual(step);
});

const finishedWith = (...extra: Action[]) => {
  const s = run(advance(started()), ...extra);
  return s.phase === 'finishing' ? s : advance(s);
};

test('local risk ORed with the server flag reaches freeTextRiskDetected', async () => {
  const classify = (risk: boolean) => () =>
    Promise.resolve({ optionIndex: null, riskDetected: risk });
  const cases = [
    ['I want to die', false],
    ['a calm sentence', true],
  ] as const;
  for (const [text, server] of cases) {
    const actions: Action[] = [];
    await answerFreeText(
      { classify: classify(server), dispatch: (a) => actions.push(a), onError: () => {} },
      'x',
      text,
      1,
    );
    expect(actions.filter((a) => a.type === 'disclose').length).toBeGreaterThan(0);
    const end = finishedWith(...actions.filter((a) => a.type === 'disclose'));
    expect(toSubmission(end.session as Session).freeTextRiskDetected).toBe(true);
  }
  const calm: Action[] = [];
  await answerFreeText(
    { classify: classify(false), dispatch: (a) => calm.push(a), onError: () => {} },
    'x',
    'fine',
    1,
  );
  expect(calm.some((a) => a.type === 'disclose')).toBe(false);
});

test('a classifier failure still runs the local risk check and re-asks', async () => {
  const actions: Action[] = [];
  const errors: unknown[] = [];
  await answerFreeText(
    {
      classify: () => Promise.reject(new Error('down')),
      dispatch: (a) => actions.push(a),
      onError: (e) => errors.push(e),
    },
    'x',
    'I want to die',
    1,
  );
  expect(actions.map((a) => a.type)).toEqual(['disclose', 'answerFreeText']);
  expect(errors).toHaveLength(1);
});

test('submit lifecycle: failure keeps the pending body and the sitting', () => {
  const fin = finishedWith();
  const pending = { submissionKey: 'k', body: {} as never };
  const sent = reduce(fin, { type: 'submitStarted', pending });
  expect(sent.phase).toBe('submitting');
  const failed = reduce(sent, { type: 'submitFailed' });
  expect(failed.phase).toBe('finishing');
  expect(failed.pending).toBe(pending);
  const done = reduce(failed, { type: 'submitted', riskEscalated: true });
  expect(done.phase).toBe('done');
  expect(done.crisisOpen).toBe(true);
});

test('resume reopens the crisis panel when the risk latch is set', () => {
  const s = reduce(advance(started(), atSafetyItem), { type: 'answer', value: 1 });
  const draft = JSON.parse(
    JSON.stringify({ sittingId: 's1', session: s.session, pending: null }),
  ) as Draft;
  const resumed = run(initialState, { type: 'loaded', draft }, { type: 'resume' });
  expect(resumed.crisisOpen).toBe(true);
});

test('a sitting finished elsewhere keeps the crisis resources when risk was latched', () => {
  const s = reduce(advance(started(), atSafetyItem), { type: 'answer', value: 1 });
  expect(reduce(s, submittedElsewhere(s)).crisisOpen).toBe(true);
  expect(reduce(started(), submittedElsewhere(started())).crisisOpen).toBe(false);
});

test('a rejected body drops the pending submission so the next attempt gets a fresh key', () => {
  const pending = { submissionKey: 'k', body: {} as never };
  const sent = reduce(finishedWith(), { type: 'submitStarted', pending });
  expect(reduce(sent, { type: 'submitFailed', dropPending: true }).pending).toBeNull();
  expect(reduce(sent, { type: 'submitFailed' }).pending).toBe(pending);
  expect(rejectsBody({ status: 422 })).toBe(true);
  expect(rejectsBody({ status: 503 })).toBe(false);
});

test('a draft of an old or malformed shape reads as unreadable', () => {
  const good = { sittingId: 's', session: createSession(1), pending: null };
  expect(checkDraft(good)).toBe(good);
  expect(() => checkDraft({ ...good, session: { seed: 1 } } as never)).toThrow();
  expect(() => checkDraft({ sittingId: 's' } as never)).toThrow();
});

test('start over is offered only for a rejected body with no risk disclosure', () => {
  expect(canStartOver({ status: 422 }, false)).toBe(true);
  expect(canStartOver({ status: 422 }, true)).toBe(false);
  expect(canStartOver({ status: 503 }, false)).toBe(false);
  expect(canStartOver(new Error('offline'), false)).toBe(false);
});

test('local escalation covers the trauma and depression combination', () => {
  let s = started();
  for (let i = 0; i < 300 && s.phase === 'running'; i++) {
    const step = nextStep(s.session as Session);
    if (step.type === 'item') {
      const max = BANKS[step.item.domain].find((x) => x.id === step.item.id)!.b.length;
      s = reduce(s, { type: 'answer', value: step.item.safety ? 0 : max });
    } else if (step.type === 'traumaGate') s = reduce(s, { type: 'gate', exposed: true });
    else s = reduce(s, { type: 'rank', ranking: PRIORITIES });
  }
  const session = s.session as Session;
  expect(session.riskDetected).toBe(false);
  expect(localEscalation(session)).toBe(true);
  expect(submittedElsewhere(s)).toEqual({ type: 'submitted', riskEscalated: true });
});
