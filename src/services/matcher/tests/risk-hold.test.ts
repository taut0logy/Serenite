import { expect, test } from 'vitest';
import { riskHeld } from '../src/domain/risk-hold.js';

const now = new Date('2026-12-10T12:00:00Z');
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);

test('riskHeld: latest escalated, escalated 6 days ago, 8 days ago', () => {
  expect(riskHeld({ riskEscalated: true, lastEscalatedAt: now }, now, 7)).toBe(true);
  expect(riskHeld({ riskEscalated: false, lastEscalatedAt: daysAgo(6) }, now, 7)).toBe(true);
  expect(riskHeld({ riskEscalated: false, lastEscalatedAt: daysAgo(8) }, now, 7)).toBe(false);
  expect(riskHeld({ riskEscalated: false, lastEscalatedAt: null }, now, 7)).toBe(false);
});
