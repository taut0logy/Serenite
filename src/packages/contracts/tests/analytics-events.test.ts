import { expect, test } from 'vitest';
import {
  AnalyticsUserPurged,
  MembershipJoined,
  ResearchConsentChanged,
  UserCreated,
} from '../src/index.js';

const at = '2026-12-08T10:00:00.000Z';

test('user.created and researchConsent.changed are strict: an email, name or extra field is rejected', () => {
  const cases = [
    [UserCreated, { userId: 'u', createdAt: at }],
    [ResearchConsentChanged, { userId: 'u', consented: true, changedAt: at }],
    [AnalyticsUserPurged, { userId: 'u' }],
  ] as const;
  for (const [def, data] of cases) {
    expect(def.data.safeParse(data).success).toBe(true);
    for (const extra of [{ email: 'a@b.co' }, { name: 'A' }, { score: 3 }]) {
      expect(def.data.safeParse({ ...data, ...extra }).success).toBe(false);
    }
  }
});

test('membership.joined parses with and without placement and policyVersion; an unknown placement is rejected', () => {
  const base = {
    groupId: 'g',
    userId: 'u',
    joinedAt: at,
    assessmentId: 'a',
    assessmentCompletedAt: at,
  };
  expect(MembershipJoined.data.safeParse(base).success).toBe(true);
  expect(
    MembershipJoined.data.safeParse({ ...base, placement: 'rematch', policyVersion: 'v1' }).success,
  ).toBe(true);
  expect(MembershipJoined.data.safeParse({ ...base, placement: 'browse' }).success).toBe(false);
  expect(MembershipJoined.data.safeParse({ ...base, policyVersion: '' }).success).toBe(false);
});
