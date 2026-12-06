import { expect, test } from 'vitest';
import { appendChat, type ChatMessage } from '../../src/domain/chat-log.js';

const msg = (n: number): ChatMessage => ({
  id: `m${n}`,
  peerId: 'p',
  name: 'N',
  text: `t${n}`,
  at: n,
});

test('chat keeps the last 200 in order', () => {
  let log: ChatMessage[] = [];
  for (let i = 0; i < 205; i++) log = appendChat(log, msg(i));
  expect(log).toHaveLength(200);
  expect(log[0]?.id).toBe('m5');
  expect(log[199]?.id).toBe('m204');
});

test('append does not mutate the input log', () => {
  const log = [msg(1)];
  appendChat(log, msg(2));
  expect(log).toHaveLength(1);
});
