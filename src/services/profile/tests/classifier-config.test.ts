import { expect, test, vi } from 'vitest';
import { classifierFromEnv } from '../src/infrastructure/openai-compatible-classifier.js';

const env = (url: string) => ({
  CLASSIFIER_BASE_URL: url,
  CLASSIFIER_API_KEY: 'k',
  CLASSIFIER_MODEL: 'm',
});

test.each(['http://example.com/v1', 'ftp://127.0.0.1/v1'])('rejects %s', (url) => {
  expect(() => classifierFromEnv(env(url), { warn: vi.fn() })).toThrow(/https/);
});

test.each([
  'https://api.example.com/v1',
  'http://127.0.0.1:9/v1',
  'http://localhost/v1',
  'http://[::1]:9/v1',
])('accepts %s', (url) => {
  expect(classifierFromEnv(env(url), { warn: vi.fn() })).not.toBeNull();
});

test('warns when unset or partly set and disables the classifier', () => {
  const warn = vi.fn();
  expect(classifierFromEnv({}, { warn })).toBeNull();
  expect(classifierFromEnv({ CLASSIFIER_MODEL: 'm' }, { warn })).toBeNull();
  expect(warn).toHaveBeenCalledTimes(2);
});
