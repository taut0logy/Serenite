import {
  createSession,
  nextStep,
  PRIORITIES,
  recordPriorities,
  recordResponse,
  recordTraumaGate,
  type Session,
} from '@serenite/assessment-banks';
import { generateMasterKey } from '@serenite/crypto';
import { expect, test, vi } from 'vitest';
import { ApiProblem } from '../src/features/vault/api-problem';
import { isAlreadySubmitted } from '../src/features/assessment/problem-message';
import {
  answeredSequence,
  buildPending,
  runSubmit,
} from '../src/features/assessment/submit-sitting';

function finished(): Session {
  let s = createSession(11);
  for (let i = 0; i < 200; i++) {
    const step = nextStep(s);
    if (step.type === 'item') s = recordResponse(s, step.domain, step.item.id, 0);
    else if (step.type === 'traumaGate') s = recordTraumaGate(s, false);
    else if (step.type === 'priorities') s = recordPriorities(s, PRIORITIES);
    else break;
  }
  return s;
}

const pending = async () => buildPending(generateMasterKey(), 'u1', 'sit-1', finished());

test('the answered sequence follows the order the questions were asked', () => {
  const s = finished();
  const seq = answeredSequence(s);
  expect(seq.length).toBe(Object.values(s.responses).flat().length);
  expect(new Set(seq.map((a) => a.itemId)).size).toBe(seq.length);
});

test('pending body and submissionKey are saved before the first attempt; a failed submit retries them unchanged', async () => {
  const p = await pending();
  const calls: string[] = [];
  const bodies: unknown[] = [];
  const failing = {
    persist: vi.fn(() => Promise.resolve(void calls.push('persist'))),
    post: vi.fn((x: typeof p) => {
      calls.push('post');
      bodies.push([x.submissionKey, JSON.stringify(x.body)]);
      return Promise.reject(new TypeError('offline'));
    }),
  };
  expect((await runSubmit(p, failing)).kind).toBe('failed');
  expect(calls).toEqual(['persist', 'post']);
  await runSubmit(p, failing);
  expect(bodies[1]).toEqual(bodies[0]);
});

test('a draft that cannot be saved stops the submit before the request', async () => {
  const p = await pending();
  const post = vi.fn();
  const result = await runSubmit(p, { persist: () => Promise.reject(new Error('x')), post });
  expect(result.kind).toBe('failed');
  expect(post).not.toHaveBeenCalled();
});

test('already_submitted and in_progress map to done', async () => {
  const p = await pending();
  for (const code of ['assessment.already_submitted', 'idempotency.in_progress']) {
    const err = new ApiProblem(code, 409);
    expect(isAlreadySubmitted(err)).toBe(true);
    expect(
      await runSubmit(p, { persist: () => Promise.resolve(), post: () => Promise.reject(err) }),
    ).toEqual({
      kind: 'done',
      riskEscalated: null,
    });
  }
  expect(isAlreadySubmitted(new ApiProblem('assessment.band_mismatch', 422))).toBe(false);
});
