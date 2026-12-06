import { expect, test } from 'vitest';
import { FakeSfu } from './support/fake-sfu.js';

test('fake sfu: consume of an unknown producer returns null; closePeer closes its producers and consumers', async () => {
  const sfu = new FakeSfu();
  const room = await sfu.openRoom('r1');
  const closed: Array<[string, string]> = [];
  room.onConsumerClosed((p, c) => closed.push([p, c]));
  expect(await room.consume('b', 'nope', {})).toBeNull();
  const send = await room.createTransport('a', 'send');
  const pid = await room.produce('a', send.id, 'audio', {}, 'mic');
  const consumer = await room.consume('b', pid, {});
  expect(consumer?.producerId).toBe(pid);
  await room.closePeer('a');
  expect(closed).toEqual([['b', consumer?.id]]);
  expect(room.producers.size).toBe(0);
  const other = await room.consume('b', pid, {});
  expect(other).toBeNull();
});
