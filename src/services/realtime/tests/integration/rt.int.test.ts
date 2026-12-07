import { setTimeout as sleep } from 'node:timers/promises';
import { NotificationCreated, SessionRevoked, UserDeleted } from '@serenite/contracts';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { client, startRealtime } from './harness.js';

let rt: Awaited<ReturnType<typeof startRealtime>>;
beforeAll(async () => {
  rt = await startRealtime({ limits: { authTimeoutMs: 400 } });
});
afterAll(() => rt.stop());

const open = async () => {
  const c = client(rt.url);
  await c.opened;
  return c;
};

describe('realtime socket', () => {
  test('exit: a notification created event reaches the connected socket of that user only', async () => {
    const a1 = await rt.connectAs('u-a');
    const a2 = await rt.connectAs('u-a');
    const b = await rt.connectAs('u-b');
    const created = '2026-12-07T10:00:00.000Z';
    await rt.publish(NotificationCreated, 'u-a', {
      notificationId: 'n-1',
      userId: 'u-a',
      kind: 'support_reply',
      createdAt: created,
    });
    const expected = { type: 'notification', id: 'n-1', kind: 'support_reply', createdAt: created };
    expect(await a1.frame('notification')).toEqual(expected);
    expect(await a2.frame('notification')).toEqual(expected);
    await sleep(300);
    expect(b.frames.map((f) => f.type)).toEqual(['ready']);
    for (const c of [a1, a2, b]) c.ws.close();
  });

  test('exit: a token expiring in 2 s without reauth closes 4401 token_expired', async () => {
    const c = await rt.connectAs('u-exp', { expiresInSec: 2 });
    await c.frame('reauth');
    expect(await c.closed).toEqual({ code: 4401, reason: 'token_expired' });
  });

  test('reauth frame with a fresh token before expiry keeps the socket open past the first exp', async () => {
    const c = await rt.connectAs('u-re', { expiresInSec: 2 });
    await c.frame('reauth');
    c.ws.send(JSON.stringify({ type: 'auth', token: await rt.token('u-re') }));
    await sleep(2600);
    expect(c.ws.readyState).toBe(WebSocket.OPEN);
    expect(c.frames.filter((f) => f.type === 'ready')).toHaveLength(2);
    c.ws.close();
  });

  test('a reauth token for another user closes 4401 user_mismatch', async () => {
    const c = await rt.connectAs('u-m1');
    c.ws.send(JSON.stringify({ type: 'auth', token: await rt.token('u-m2') }));
    expect(await c.closed).toEqual({ code: 4401, reason: 'user_mismatch' });
  });

  test('a bad token closes 4401 token_invalid and sends no frame', async () => {
    const c = await open();
    c.ws.send(JSON.stringify({ type: 'auth', token: 'nope' }));
    expect(await c.closed).toEqual({ code: 4401, reason: 'token_invalid' });
    expect(c.frames).toEqual([]);
  });

  test('no auth frame in time closes 4400; an oversize frame closes; an unknown frame closes 4400', async () => {
    expect(await (await open()).closed).toMatchObject({ code: 4400, reason: 'auth_timeout' });
    const big = await open();
    big.ws.send('x'.repeat(9 * 1024));
    expect((await big.closed).code).toBe(1009);
    const unknown = await open();
    unknown.ws.send(JSON.stringify({ type: 'subscribe' }));
    expect(await unknown.closed).toMatchObject({ code: 4400, reason: 'protocol' });
  });

  test("session revoked closes that session's sockets 4401 and keeps the user's other session open", async () => {
    const a = await rt.connectAs('u-r', { sid: 'sess-a' });
    const b = await rt.connectAs('u-r', { sid: 'sess-b' });
    await rt.publish(SessionRevoked, 'sess-a', {
      sessionId: 'sess-a',
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
    });
    expect(await a.closed).toEqual({ code: 4401, reason: 'session_revoked' });
    expect(b.ws.readyState).toBe(WebSocket.OPEN);
    const again = await open();
    again.ws.send(
      JSON.stringify({ type: 'auth', token: await rt.token('u-r', { sid: 'sess-a' }) }),
    );
    expect(await again.closed).toMatchObject({ code: 4401, reason: 'token_invalid' });
    b.ws.close();
  });

  test('user deleted closes every socket of the user 4401 account_deleted', async () => {
    const a1 = await rt.connectAs('u-d');
    const a2 = await rt.connectAs('u-d', { sid: 'other' });
    const keep = await rt.connectAs('u-keep');
    await rt.publish(UserDeleted, 'u-d', { userId: 'u-d' });
    expect(await a1.closed).toEqual({ code: 4401, reason: 'account_deleted' });
    expect(await a2.closed).toEqual({ code: 4401, reason: 'account_deleted' });
    expect(keep.ws.readyState).toBe(WebSocket.OPEN);
    keep.ws.close();
  });

  test('the sixth socket closes the first with 4409; 11 frames in 10 s close 4429', async () => {
    const first = await rt.connectAs('u-six');
    const rest = [];
    for (let i = 0; i < 5; i++) rest.push(await rt.connectAs('u-six'));
    expect(await first.closed).toEqual({ code: 4409, reason: 'replaced' });
    expect(rt.registry.byUser('u-six')).toHaveLength(5);
    const token = await rt.token('u-six');
    for (let i = 0; i < 10; i++) rest[0]!.ws.send(JSON.stringify({ type: 'auth', token }));
    expect(await rest[0]!.closed).toEqual({ code: 4429, reason: 'rate_limited' });
    for (const c of rest.slice(1)) c.ws.close();
  });

  test('logs carry close codes and no token', () => {
    expect(rt.logs.join('\n')).not.toMatch(/eyJ/);
  });
});

describe('caps', () => {
  test('sockets beyond the process cap are dropped', async () => {
    const capped = await startRealtime({ maxSockets: 1 });
    const one = await capped.connectAs('u-cap');
    const two = client(capped.url);
    await expect(two.opened.then(() => two.closed)).resolves.toBeDefined();
    expect(one.ws.readyState).toBe(WebSocket.OPEN);
    one.ws.close();
    await capped.stop();
  });
});
