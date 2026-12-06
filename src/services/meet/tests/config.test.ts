import { describe, expect, test } from 'vitest';
import { EXAMPLE_SESSION_SECRET, parseConfig } from '../src/config.js';

const secret = Buffer.alloc(32, 7).toString('base64');
const base = {
  DATABASE_URL: 'postgres://meet:x@127.0.0.1:5432/meet',
  NATS_URL: 'nats://127.0.0.1:4222',
  NATS_PASSWORD: 'x',
  AUTH_JWKS_URL: 'http://127.0.0.1:4010/v1/auth/jwks',
  GROUPS_JWKS_URL: 'http://127.0.0.1:4041/.well-known/jwks.json',
  MEET_SESSION_SECRET: secret,
};
const prod = {
  ...base,
  NODE_ENV: 'production',
  MEET_ANNOUNCED_ADDRESS: '203.0.113.5',
  MEET_TURN_SECRET: 's',
};

describe('parseConfig', () => {
  test('production refuses empty or example session secret and a missing announced address', () => {
    expect(parseConfig(prod).announcedAddress).toBe('203.0.113.5');
    expect(() => parseConfig({ ...prod, MEET_SESSION_SECRET: '' })).toThrow();
    expect(() => parseConfig({ ...prod, MEET_SESSION_SECRET: EXAMPLE_SESSION_SECRET })).toThrow(
      /example/,
    );
    expect(() => parseConfig({ ...prod, MEET_ANNOUNCED_ADDRESS: '' })).toThrow(/ANNOUNCED/);
    expect(() => parseConfig({ ...prod, MEET_TURN_SECRET: '' })).toThrow(/TURN_SECRET/);
    expect(() => parseConfig({ ...base, MEET_SESSION_SECRET: 'c2hvcnQ=' })).toThrow();
    const example = { ...base, MEET_SESSION_SECRET: EXAMPLE_SESSION_SECRET };
    expect(() => parseConfig(example)).toThrow(/example/);
    expect(() => parseConfig({ ...example, NODE_ENV: 'staging' })).toThrow(/example/);
    expect(() => parseConfig({ ...example, NODE_ENV: 'development' })).not.toThrow();
    expect(parseConfig(base).announcedAddress).toBe('127.0.0.1');
  });

  test('workers 1..4, subscribe viewport|all, TURN secret required when URLs are set', () => {
    expect(parseConfig(base)).toMatchObject({ workers: 1, subscribe: 'viewport', turnUrls: [] });
    expect(parseConfig({ ...base, MEET_WORKERS: '4', MEET_SUBSCRIBE: 'all' })).toMatchObject({
      workers: 4,
      subscribe: 'all',
    });
    expect(() => parseConfig({ ...base, MEET_WORKERS: '0' })).toThrow();
    expect(() => parseConfig({ ...base, MEET_WORKERS: '5' })).toThrow();
    expect(() => parseConfig({ ...base, MEET_SUBSCRIBE: 'some' })).toThrow();
    const turn = { ...base, MEET_TURN_URLS: 'turn:a:3478, turn:b:3478' };
    expect(() => parseConfig(turn)).toThrow(/TURN_SECRET/);
    expect(parseConfig({ ...turn, MEET_TURN_SECRET: 's' }).turnUrls).toEqual([
      'turn:a:3478',
      'turn:b:3478',
    ]);
  });
});
