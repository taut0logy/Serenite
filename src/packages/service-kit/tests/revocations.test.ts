import type { Msg, NatsConnection, SubscriptionOptions } from '@nats-io/transport-node';
import { buildEnvelope, SessionRevoked } from '@serenite/contracts';
import pino from 'pino';
import { expect, test } from 'vitest';
import { SessionDenylist } from '../src/auth/denylist.js';
import { subscribeRevocations } from '../src/auth/revocations.js';

test('a revocation event denylists the session until it expires', () => {
  let subject = '';
  let deliver: (raw: unknown) => void = () => undefined;
  const nc = {
    subscribe: (s: string, opts: SubscriptionOptions) => {
      subject = s;
      deliver = (raw) => void opts.callback?.(null, { json: () => raw } as Msg);
    },
  } as unknown as NatsConnection;
  const denylist = new SessionDenylist();
  subscribeRevocations(nc, denylist, pino({ level: 'silent' }));
  expect(subject).toBe('auth.session.revoked.v1');

  const expiresAt = new Date(Date.now() + 600_000).toISOString();
  const event = (sessionId: string) =>
    buildEnvelope(SessionRevoked, {
      subject: sessionId,
      aggregateVersion: 1,
      data: { sessionId, expiresAt },
    });
  deliver(event('s1'));
  deliver({ ...event('s2'), source: 'profile' });
  expect(denylist.has('s1')).toBe(true);
  expect(denylist.has('s2')).toBe(false);
});
