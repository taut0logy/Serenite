import { expect, test, vi } from 'vitest';
import { sendDefaultsOnce } from '../src/features/notifications/once-per-session';

const memory = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  };
};

test('defaults go once per session per user, again for another user, and retry after a failure', async () => {
  const store = memory();
  const send = vi.fn(() => Promise.resolve());
  const d = { locale: 'bn', timeZone: 'Asia/Dhaka' } as const;
  await sendDefaultsOnce('a', d, send, store);
  await sendDefaultsOnce('a', d, send, store);
  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith(d);
  await sendDefaultsOnce('b', d, send, store);
  expect(send).toHaveBeenCalledTimes(2);
  const failing = vi.fn(() => Promise.reject(new Error('401')));
  await sendDefaultsOnce('c', d, failing, store);
  await sendDefaultsOnce('c', d, failing, store);
  expect(failing).toHaveBeenCalledTimes(2);
});
