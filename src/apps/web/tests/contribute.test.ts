import {
  createSession,
  nextStep,
  PARAMETER_SET_ID,
  PRIORITIES,
  recordPriorities,
  recordResponse,
  recordTraumaGate,
  type Session,
} from '@serenite/assessment-banks';
import { expect, test, vi } from 'vitest';
import { contribute } from '../src/features/assessment/contribute';
import type { ContributionBody } from '../src/features/assessment/results-api';

function finished(): Session {
  let s = createSession(5);
  for (let i = 0; i < 200; i++) {
    const step = nextStep(s);
    if (step.type === 'item') s = recordResponse(s, step.domain, step.item.id, 1, 900);
    else if (step.type === 'traumaGate') s = recordTraumaGate(s, false);
    else if (step.type === 'priorities') s = recordPriorities(s, PRIORITIES);
    else break;
  }
  return s;
}

test('contribute posts the sequence with a fresh respondent key and never throws', async () => {
  const send = vi
    .fn<(body: ContributionBody) => Promise<unknown>>()
    .mockResolvedValue({ stored: 1 });
  await contribute(finished(), true, send);
  await contribute(finished(), true, send);
  const [first, second] = send.mock.calls.map(([body]) => body) as [
    ContributionBody,
    ContributionBody,
  ];
  expect(first.parameterSetId).toBe(PARAMETER_SET_ID);
  expect(first.responses.length).toBeGreaterThan(0);
  expect(first.responses[0]).toEqual({
    itemId: first.responses[0]?.itemId,
    value: 1,
    responseTimeMs: 900,
  });
  expect(first.respondentKey).not.toBe(second.respondentKey);
  expect(Object.keys(first).sort()).toEqual(['parameterSetId', 'respondentKey', 'responses']);
  await expect(
    contribute(finished(), true, () => Promise.reject(new Error('down'))),
  ).resolves.toBeUndefined();
});

test('contribute does nothing when consent is off', async () => {
  const send = vi.fn<(body: ContributionBody) => Promise<unknown>>();
  await contribute(finished(), false, send);
  expect(send).not.toHaveBeenCalled();
});
