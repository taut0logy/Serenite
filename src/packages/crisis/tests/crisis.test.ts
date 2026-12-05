import { expect, test } from 'vitest';
import data from '../src/resources.json' with { type: 'json' };
import { CRISIS_RESOURCES, detectRisk, dialable } from '../src/index.js';

test('resources are ordered emergency, crisis, health whatever the file order', () => {
  expect(data.resources.map((r) => r.kind)).not.toEqual(['emergency', 'crisis', 'health']);
  expect(CRISIS_RESOURCES.map((r) => r.kind)).toEqual(['emergency', 'crisis', 'health']);
});

test('dialable keeps digits and plus only', () => {
  expect(dialable('09612-119911')).toBe('09612119911');
  expect(dialable('+880 1-234')).toBe('+8801234');
});

test.each([
  'I want to die',
  'thinking about SUICIDE',
  "I don't want to be here anymore",
  'cutting myself',
  'no reason to go on',
])('detects %s', (t) => expect(detectRisk(t)).toBe(true));
test.each(['I had a good week', 'work is killing the mood'])('ignores %s', (t) =>
  expect(detectRisk(t)).toBe(false),
);

test('every pattern compiles; every resource has a known kind, a dialable number, hours and source', () => {
  expect(data.riskPatterns).toHaveLength(10);
  for (const p of data.riskPatterns) expect(() => new RegExp(p, 'i')).not.toThrow();
  for (const r of CRISIS_RESOURCES) {
    expect(['emergency', 'crisis', 'health']).toContain(r.kind);
    expect(dialable(r.number)).toMatch(/^\+?\d+$/);
    expect(r.hours).not.toBe('');
    expect(r.source).toMatch(/^https:\/\//);
  }
});
