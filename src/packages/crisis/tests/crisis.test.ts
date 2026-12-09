import { expect, test } from 'vitest';
import data from '../src/resources.json' with { type: 'json' };
import { CRISIS_RESOURCES, detectRisk, dialable } from '../src/index.js';

test('resources are ordered emergency, crisis, health whatever the file order', () => {
  expect(data.resources.map((r) => r.kind)).not.toEqual(['emergency', 'crisis', 'health']);
  expect(CRISIS_RESOURCES.map((r) => r.kind)).toEqual(['emergency', 'crisis', 'health']);
});

test('dialable keeps digits and a leading plus only', () => {
  expect(dialable('09612-119911')).toBe('09612119911');
  expect(dialable('+880 1-234')).toBe('+8801234');
  expect(dialable('1+2')).toBe('12');
});

test.each([
  'I might kill myself',
  'thinking of ending my life',
  'I wanted to die',
  "they'd be better off dead",
  'thinking about SUICIDE',
  'cutting myself again',
  'a history of self-harm',
  'I don\u2019t want to be here anymore',
  'I could take my own life',
  'there is no reason to go on',
  'আমি মরে যেতে চাই',
])('detects %s', (t) => expect(detectRisk(t)).toBe(true));

test.each([
  'I had a good week',
  'work is killing the mood',
  'I want to dine out',
  'আজ আমার দিনটা ভালো কেটেছে',
])('ignores %s', (t) => expect(detectRisk(t)).toBe(false));

test('every pattern compiles; every resource has a known kind, a dialable number, hours and source', () => {
  expect(data.riskPatterns).toHaveLength(20);
  for (const p of data.riskPatterns) expect(() => new RegExp(p, 'i')).not.toThrow();
  for (const r of CRISIS_RESOURCES) {
    expect(['emergency', 'crisis', 'health']).toContain(r.kind);
    expect(dialable(r.number)).toMatch(/^\+?\d+$/);
    expect(r.hours).not.toBe('');
    expect(r.source).toMatch(/^https:\/\//);
  }
});
