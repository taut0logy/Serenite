import { expect, test } from 'vitest';
import { requiredEnv } from '../src/infrastructure/required-env.js';

test('returns a set value', () => {
  expect(requiredEnv({ K: 'postgres://u:s3cret@db/p' }, 'K')).toBe('postgres://u:s3cret@db/p');
});

test.each([undefined, '', '<NATS_PROFILE_PASSWORD>', 'postgres://p:<PG_PROFILE_PASSWORD>@db/p'])(
  'refuses %j',
  (value) => {
    expect(() => requiredEnv({ K: value }, 'K')).toThrow();
  },
);
