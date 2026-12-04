import { expect, test } from 'vitest';
import { AppError, toProblem } from '../src/errors.js';

test('AppError maps to its own code and status', () => {
  expect(
    toProblem(new AppError('group.full', 409, 'No seats'), '/v1/groups/1/members'),
  ).toMatchObject({
    status: 409,
    code: 'group.full',
    detail: 'No seats',
    instance: '/v1/groups/1/members',
  });
});

test('unknown errors never leak their message', () => {
  const p = toProblem(new Error('db password is hunter2'), '/x');
  expect(p).toMatchObject({ status: 500, code: 'internal' });
  expect(JSON.stringify(p)).not.toContain('hunter2');
});
