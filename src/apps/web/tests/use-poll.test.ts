import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { startPoll } from '../src/features/support/use-poll';

function fakePage() {
  const target = new EventTarget();
  const page = {
    visibilityState: 'visible',
    addEventListener: (type: string, fn: () => void) => target.addEventListener(type, fn),
    removeEventListener: (type: string, fn: () => void) => target.removeEventListener(type, fn),
    show(state: 'visible' | 'hidden') {
      page.visibilityState = state;
      target.dispatchEvent(new Event('visibilitychange'));
    },
  };
  return page;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test('usePoll: one request in flight, pauses when hidden, resumes when visible', async () => {
  const page = fakePage();
  let release: () => void = () => {};
  const load = vi.fn(() => new Promise<void>((resolve) => (release = resolve)));
  const stop = startPoll(load, 1000, page);

  await vi.advanceTimersByTimeAsync(1000);
  expect(load).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(5000);
  expect(load).toHaveBeenCalledTimes(1);

  release();
  await vi.advanceTimersByTimeAsync(1000);
  expect(load).toHaveBeenCalledTimes(2);
  release();
  await vi.advanceTimersByTimeAsync(0);

  page.show('hidden');
  await vi.advanceTimersByTimeAsync(10_000);
  expect(load).toHaveBeenCalledTimes(2);

  page.show('visible');
  await vi.advanceTimersByTimeAsync(0);
  expect(load).toHaveBeenCalledTimes(3);

  stop();
  release();
  await vi.advanceTimersByTimeAsync(10_000);
  expect(load).toHaveBeenCalledTimes(3);
});

test('a failing load does not stop the polling', async () => {
  const load = vi.fn().mockRejectedValue(new Error('down'));
  const stop = startPoll(load, 1000, fakePage());
  await vi.advanceTimersByTimeAsync(3000);
  expect(load).toHaveBeenCalledTimes(3);
  stop();
});
