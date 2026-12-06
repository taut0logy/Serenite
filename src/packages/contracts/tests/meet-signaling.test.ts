import { expect, test } from 'vitest';
import { ClientRequest, MEET_LIMITS } from '../src/index.js';

const req = (method: string, data: unknown) => ClientRequest.safeParse({ id: 1, method, data });

test('hello takes exactly one of joinToken and sessionPass', () => {
  expect(req('hello', { joinToken: 't' }).success).toBe(true);
  expect(req('hello', { sessionPass: 'p' }).success).toBe(true);
  expect(req('hello', {}).success).toBe(false);
  expect(req('hello', { joinToken: 't', sessionPass: 'p' }).success).toBe(false);
});

test('chat text over 1000 after trim, poll with 1 or 6 options, viewport of 17 tiles are rejected', () => {
  expect(req('chat.send', { text: `  ${'a'.repeat(MEET_LIMITS.chatMax)}  ` }).success).toBe(true);
  expect(req('chat.send', { text: 'a'.repeat(1001) }).success).toBe(false);
  expect(req('chat.send', { text: '   ' }).success).toBe(false);
  const poll = (n: number) =>
    req('poll.create', { question: 'q', options: Array.from({ length: n }, (_, i) => `o${i}`) });
  expect([1, 2, 5, 6].map((n) => poll(n).success)).toEqual([false, true, true, false]);
  const tiles = (n: number) =>
    req('viewport', {
      visible: Array.from({ length: n }, (_, i) => ({ producerId: `p${i}`, width: 320 })),
      pinned: [],
    });
  expect(tiles(16).success).toBe(true);
  expect(tiles(17).success).toBe(false);
  expect(req('viewport', { visible: [{ producerId: 'p', width: 8001 }], pinned: [] }).success).toBe(
    false,
  );
});

test('unknown methods and extra fields are rejected; empty-data methods parse', () => {
  expect(req('nope', {}).success).toBe(false);
  expect(req('leave', {}).success).toBe(true);
  expect(req('reaction.send', { emoji: 'fire' }).success).toBe(false);
  expect(
    req('produce', { transportId: 't', kind: 'audio', rtpParameters: {}, source: 'mic' }).success,
  ).toBe(true);
});

test('mute takes mic or cam only', () => {
  expect(req('mute', { peerId: 'p', kind: 'cam' }).success).toBe(true);
  expect(req('mute', { peerId: 'p', kind: 'screen' }).success).toBe(false);
});
