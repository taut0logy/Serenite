import { expect, test, vi } from 'vitest';
import { createConnectionRegistry } from '../src/application/connection-registry.js';
import { createLifecycle } from '../src/application/connection-lifecycle.js';
import type { RtSocket, Timers } from '../src/application/ports.js';

function fakeTimers() {
  const live = new Set<() => void>();
  const timers: Timers = {
    after(_ms, fn) {
      live.add(fn);
      return () => void live.delete(fn);
    },
    every(_ms, fn) {
      live.add(fn);
      return () => void live.delete(fn);
    },
  };
  return { timers, live };
}

function setup(preAuth = 1) {
  const { timers, live } = fakeTimers();
  const registry = createConnectionRegistry();
  const sent: string[] = [];
  const socket: RtSocket = {
    isOpen: () => true,
    send: (t) => void sent.push(t),
    close: () => undefined,
    terminate: () => undefined,
    ping: () => undefined,
  };
  const lifecycle = createLifecycle({
    verify: () =>
      Promise.resolve({ userId: 'u1', sessionId: 's1', exp: new Date(Date.now() + 6e5) }),
    registry,
    maxSockets: 10,
    timers,
    clock: () => new Date(),
    now: () => Date.now(),
    limits: { preAuth },
    log: () => undefined,
  });
  return { lifecycle, registry, socket, live, sent };
}

test('after close no timer callback runs and the pre-auth count is back to zero', () => {
  const { lifecycle, socket, live } = setup();
  const conn = lifecycle.open(socket)!;
  expect(live.size).toBe(2);
  conn.onClosed(1000);
  expect(live.size).toBe(0);
  expect(lifecycle.open(socket)).not.toBeNull();
});

test('an authenticated socket that closes frees its registry entry and its pre-auth slot once', async () => {
  const { lifecycle, registry, socket, sent } = setup();
  const conn = lifecycle.open(socket)!;
  conn.onFrame(JSON.stringify({ type: 'auth', token: 't' }));
  await vi.waitFor(() => expect(sent).toHaveLength(1));
  expect(registry.size()).toBe(1);
  expect(lifecycle.open(socket)).not.toBeNull();
  conn.onClosed(1000);
  conn.onClosed(1000);
  expect(registry.size()).toBe(0);
  expect(lifecycle.open(socket)).toBeNull();
});
