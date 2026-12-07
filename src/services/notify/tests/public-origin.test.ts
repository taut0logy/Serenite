import { expect, test } from 'vitest';
import { checkPublicOrigin } from '../src/domain/public-origin.js';

test('PUBLIC_ORIGIN must be https unless it is the dev origin', () => {
  expect(checkPublicOrigin('https://serenite.example')).toBe('https://serenite.example');
  expect(checkPublicOrigin('http://127.0.0.1:8081', 'http://127.0.0.1:8081')).toBe(
    'http://127.0.0.1:8081',
  );
  expect(() => checkPublicOrigin('http://serenite.example', 'http://127.0.0.1:8081')).toThrow();
});
