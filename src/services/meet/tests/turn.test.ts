import { createHmac } from 'node:crypto';
import { describe, expect, test } from 'vitest';
import { iceServers } from '../src/infrastructure/turn.js';

const now = new Date('2026-12-06T10:00:00Z');

describe('iceServers', () => {
  test('username is expiry:random with no user id; credential is base64 HMAC-SHA1', () => {
    const [stun, turn] = iceServers(
      { urls: ['stun:s.example:3478', 'turn:t.example:3478?transport=udp'], secret: 'shh' },
      now,
    );
    expect(stun).toEqual({ urls: ['stun:s.example:3478'] });
    const [expiry, random] = (turn?.username ?? '').split(':');
    expect(Number(expiry)).toBe(now.getTime() / 1000 + 4 * 3600);
    expect(random).toMatch(/^[0-9a-f]{16}$/);
    expect(turn?.credential).toBe(
      createHmac('sha1', 'shh')
        .update(turn?.username ?? '')
        .digest('base64'),
    );
  });

  test('empty urls give no servers', () => {
    expect(iceServers({ urls: [], secret: '' }, now)).toEqual([]);
  });
});
