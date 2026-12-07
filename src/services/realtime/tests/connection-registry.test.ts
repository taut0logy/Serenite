import { expect, test } from 'vitest';
import { createConnectionRegistry } from '../src/application/connection-registry.js';
import { authenticate } from '../src/application/authenticate.js';
import { TokenRejected, type RtChannel } from '../src/application/ports.js';

const chan = (): RtChannel => ({ send: () => undefined, close: () => undefined });

test('registry: the sixth socket of a user returns the oldest to replace; bySession finds rebinds', () => {
  const r = createConnectionRegistry();
  const first = chan();
  expect(r.add('u1', 's1', first)).toBeNull();
  for (let i = 0; i < 4; i++) expect(r.add('u1', 's1', chan())).toBeNull();
  const other = chan();
  r.add('u2', 's9', other);
  expect(r.add('u1', 's1', chan())).toBe(first);
  expect(r.byUser('u1')).toHaveLength(5);
  expect(r.byUser('u2')).toEqual([other]);
  r.rebind(other, 's10');
  expect(r.bySession('s9')).toEqual([]);
  expect(r.bySession('s10')).toEqual([other]);
  r.remove(other);
  expect(r.size()).toBe(5);
});

const principal = (userId: string) => ({
  userId,
  sessionId: 's1',
  exp: new Date(),
});

test('authenticate: another sub on reauth is user_mismatch; a denylisted session is token_invalid', async () => {
  const ok = () => Promise.resolve(principal('u2'));
  expect(await authenticate(ok, 't', { userId: 'u1' })).toEqual({ close: 'user_mismatch' });
  expect(await authenticate(ok, 't', { userId: 'u2' })).toMatchObject({
    principal: { userId: 'u2' },
  });
  const revoked = () => Promise.reject(new TokenRejected(false));
  expect(await authenticate(revoked, 't', null)).toEqual({ close: 'token_invalid' });
  const expired = () => Promise.reject(new TokenRejected(true));
  expect(await authenticate(expired, 't', null)).toEqual({ close: 'token_expired' });
  const down = () => Promise.reject(new Error('jwks down'));
  await expect(authenticate(down, 't', null)).rejects.toThrow('jwks down');
});
