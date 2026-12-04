import { expect, test } from 'vitest';
import { z } from 'zod';
import { cursorPage, problemSchema } from '../src/index.js';

test('cursorPage shape', () => {
  const P = cursorPage(z.object({ id: z.string() }));
  expect(P.parse({ items: [{ id: 'a' }], nextCursor: null }).items).toHaveLength(1);
  expect(P.safeParse({ items: [] }).success).toBe(false);
});

test('problem requires a code', () => {
  expect(problemSchema.safeParse({ type: 'about:blank', title: 'x', status: 409 }).success).toBe(
    false,
  );
});
