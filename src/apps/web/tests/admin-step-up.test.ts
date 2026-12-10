import { afterEach, expect, test, vi } from 'vitest';
import {
  STEP_UP_CLEAR_EVENT,
  STEP_UP_EVENT,
  StepUpRequired,
  withStepUp,
} from '../src/features/admin/step-up';
import { REASON_MAX, reasonIssue, typedMatches } from '../src/features/admin/reason';

const listen = () => {
  const dispatchEvent = vi.fn();
  vi.stubGlobal('window', { dispatchEvent });
  return dispatchEvent;
};
afterEach(() => vi.unstubAllGlobals());

test.each([
  ['auth.reauth_required', 'reauth'],
  ['auth.two_factor_required', 'two_factor'],
])('%s raises the step-up notice and stops the caller', async (code, kind) => {
  const dispatchEvent = listen();
  await expect(
    withStepUp(() => Promise.reject(Object.assign(new Error(code), { code, status: 403 }))),
  ).rejects.toMatchObject({
    kind,
  });
  const event = dispatchEvent.mock.calls[0]?.[0] as CustomEvent;
  expect(event.type).toBe(STEP_UP_EVENT);
  expect(event.detail).toBe(kind);
});

test('other failures and successes pass through untouched', async () => {
  const dispatchEvent = listen();
  const other = Object.assign(new Error('x'), { code: 'admin.last_admin', status: 409 });
  await expect(withStepUp(() => Promise.reject(other))).rejects.toBe(other);
  await expect(withStepUp(() => Promise.resolve(7))).resolves.toBe(7);
  const types = dispatchEvent.mock.calls.map(([e]) => (e as Event).type);
  expect(types).toEqual([STEP_UP_CLEAR_EVENT]);
  expect(new StepUpRequired('reauth')).toBeInstanceOf(Error);
});

test('a reason is required and capped', () => {
  expect(reasonIssue('')).toBe('required');
  expect(reasonIssue('   ')).toBe('required');
  expect(reasonIssue('x'.repeat(REASON_MAX + 1))).toBe('tooLong');
  expect(reasonIssue('x'.repeat(REASON_MAX))).toBeNull();
});

test('delete needs the typed email to match', () => {
  expect(typedMatches(' Sam@Example.com ', 'sam@example.com')).toBe(true);
  expect(typedMatches('sam@example.org', 'sam@example.com')).toBe(false);
  expect(typedMatches('', 'sam@example.com')).toBe(false);
});
