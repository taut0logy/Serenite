import { describe, expect, test } from 'vitest';
import { admit } from '../src/application/admit.js';
import { sendChat, setHand, toggleChat } from '../src/application/chat.js';
import { endMeeting } from '../src/application/end-meeting.js';
import { askUnmute, mute, remove } from '../src/application/moderate.js';
import { closePollAction, createPollAction, votePoll } from '../src/application/poll-actions.js';
import { produce } from '../src/application/produce.js';
import { ready } from '../src/application/ready.js';
import { createTransport } from '../src/application/transport.js';
import { makeWorld, T0, type FakeChannel } from './support/world.js';
import type { Conn } from '../src/application/deps.js';

const fac = { userId: 'f1', name: 'Host', role: 'facilitator' } as const;
const code = (p: Promise<unknown> | (() => unknown), c: string) =>
  typeof p === 'function'
    ? expect(p).toThrow(expect.objectContaining({ code: c }))
    : expect(p).rejects.toMatchObject({ code: c });
type C = Conn & { channel: FakeChannel };

async function setup() {
  const w = makeWorld();
  const f = await w.join(fac);
  const k = await w.join();
  await admit(w.deps, f.conn, { peerId: k.reply.peerId }, T0);
  const mic = async (c: C) => {
    ready(c, { rtpCapabilities: {} });
    const t = await createTransport(c, { direction: 'send' });
    return produce(c, {
      transportId: t.transportId,
      kind: 'audio',
      rtpParameters: {},
      source: 'mic',
    });
  };
  return { w, f, k, peer: k.reply.peerId, mic };
}

describe('moderation', () => {
  test('mute pauses the target mic and tells the target; there is no remote unmute', async () => {
    const { w, f, k, peer, mic } = await setup();
    const { producerId } = await mic(k.conn);
    await mute(f.conn, { peerId: peer, kind: 'mic' });
    expect(w.sfu.rooms.get('occ-1')?.producers.get(producerId)?.paused).toBe(true);
    expect(w.room().state.peers.get(peer)?.mic).toBe(false);
    expect(k.conn.channel.last('muted')?.data).toEqual({ kind: 'mic' });
    expect(f.conn.channel.last('muted')).toBeUndefined();
    expect(f.conn.channel.last('producer.paused')?.data).toEqual({ producerId });
    expect(f.conn.channel.last('peer.updated')?.data).toMatchObject({ id: peer, mic: false });
    askUnmute(f.conn, { peerId: peer });
    expect(k.conn.channel.last('unmute.asked')).toBeDefined();
    expect(w.sfu.rooms.get('occ-1')?.calls.filter((c) => c.includes('false'))).toEqual([]);
  });

  test('participant cannot remove, mute or end in a hosted room (forbidden)', async () => {
    const { w, f, k } = await setup();
    const fp = f.reply.peerId;
    await code(mute(k.conn, { peerId: fp, kind: 'mic' }), 'meet.forbidden');
    await code(remove(w.deps, k.conn, { peerId: fp }, T0), 'meet.forbidden');
    await code(endMeeting(w.deps, k.conn, T0), 'meet.forbidden');
    await code(() => askUnmute(k.conn, { peerId: fp }), 'meet.forbidden');
  });

  test('remove closes attendance as removed and the pass no longer resumes', async () => {
    const { w, f, k, peer } = await setup();
    const pass = (k.conn.channel.last('admitted')?.data as { sessionPass: string }).sessionPass;
    await remove(w.deps, f.conn, { peerId: peer }, T0);
    expect(k.conn.channel.last('terminal')?.data).toEqual({ reason: 'removed' });
    expect(k.conn.channel.closed?.code).toBe(4403);
    expect(w.rows.find((r) => r.userId === 'u1')?.reason).toBe('removed');
    expect(w.room().denied.has('u1')).toBe(true);
    expect(f.conn.channel.last('peer.left')?.data).toEqual({ peerId: peer });
    await code(w.hello(w.newConn(), { sessionPass: pass }), 'meet.session_invalid');
  });
});

describe('chat, hands and polls', () => {
  test('chat off: chat.send answers chat_off; poll counts appear only after close', async () => {
    const { w, f, k } = await setup();
    sendChat(w.deps, k.conn, { text: 'hello' }, T0);
    expect(f.conn.channel.last('chat.message')?.data).toMatchObject({
      text: 'hello',
      name: 'Ayesha',
    });
    expect(w.room().chat).toHaveLength(1);
    await code(() => toggleChat(k.conn, { enabled: false }), 'meet.forbidden');
    toggleChat(f.conn, { enabled: false });
    expect(k.conn.channel.last('chat.state')?.data).toEqual({ enabled: false });
    await code(() => sendChat(w.deps, k.conn, { text: 'x' }, T0), 'meet.chat_off');
    setHand(k.conn, { raised: true });
    expect(f.conn.channel.last('peer.updated')?.data).toMatchObject({ hand: true });

    await code(
      () => createPollAction(w.deps, k.conn, { question: 'q', options: ['a', 'b'] }),
      'meet.forbidden',
    );
    const { pollId } = createPollAction(w.deps, f.conn, {
      question: 'Fine?',
      options: ['yes', 'no'],
    });
    await code(
      () => createPollAction(w.deps, f.conn, { question: 'q', options: ['a', 'b'] }),
      'meet.poll_open',
    );
    votePoll(k.conn, { pollId, option: 1 });
    votePoll(f.conn, { pollId, option: 1 });
    await code(() => votePoll(k.conn, { pollId, option: 9 }), 'meet.validation');
    expect(k.conn.channel.last('poll.state')?.data).toMatchObject({ mine: null, counts: null });
    closePollAction(f.conn, { pollId });
    expect(k.conn.channel.last('poll.state')?.data).toMatchObject({
      closed: true,
      mine: 1,
      counts: [0, 2],
    });
    await code(() => votePoll(k.conn, { pollId, option: 0 }), 'meet.validation');
  });
});
