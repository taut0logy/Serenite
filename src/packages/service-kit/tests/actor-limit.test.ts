import type { FastifyReply, FastifyRequest } from 'fastify';
import { expect, test } from 'vitest';
import { actorLimit } from '../src/index.js';

test('limits each actor separately and lets them back in after the window', () => {
  let t = 0;
  const limit = actorLimit({ max: 2, windowMs: 1000, now: () => t });
  const hit = (userId: string): unknown => {
    let out: unknown;
    const req = { user: { userId } } as unknown as FastifyRequest;
    (limit as (...a: unknown[]) => void).call(null, req, {} as FastifyReply, (e?: unknown) => {
      out = e;
    });
    return out;
  };
  expect([hit('a'), hit('a')]).toEqual([undefined, undefined]);
  expect(hit('a')).toMatchObject({ code: 'request.rate_limited', status: 429 });
  expect(hit('b')).toBeUndefined();
  t = 1001;
  expect(hit('a')).toBeUndefined();
});
