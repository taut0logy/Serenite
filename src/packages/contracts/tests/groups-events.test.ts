import { expect, test } from 'vitest';
import {
  EVENT_TYPE_RE,
  GroupChanged,
  GroupsUserPurged,
  JOIN_TOKEN_TTL_SECONDS,
  JoinTokenClaims,
  MatcherUserPurged,
  MembershipJoined,
  MembershipLeft,
  OccurrenceCancelled,
  OccurrenceRescheduled,
  OccurrenceScheduled,
  OccurrencesTick,
  RematchProposed,
  RematchResolved,
  RematchTick,
  STREAMS,
  SupportClaimed,
  SupportClosed,
  SupportMessage,
  SupportOpened,
} from '../src/index.js';

const at = '2026-12-06T10:00:00.000Z';

test('support events reject a text or body field', () => {
  const cases = [
    [SupportOpened, { threadId: 't', memberId: 'm', openedAt: at }],
    [SupportClosed, { threadId: 't', memberId: 'm', closedAt: at }],
    [SupportClaimed, { threadId: 't', memberId: 'm', responderId: 'r', claimedAt: at }],
    [SupportMessage, { threadId: 't', memberId: 'm', messageId: 'x', senderId: 'm', sentAt: at }],
  ] as const;
  for (const [def, data] of cases) {
    expect(def.data.safeParse(data).success).toBe(true);
    for (const extra of [{ text: 'hi' }, { body: 'hi' }]) {
      expect(def.data.safeParse({ ...data, ...extra }).success).toBe(false);
    }
  }
});

test('rematch proposed needs one to three alternatives with integer scores', () => {
  const alt = (score: number) => ({ groupId: 'g', score });
  const proposed = (alternatives: unknown[]) => ({
    proposalId: 'p',
    userId: 'u',
    currentGroupId: 'g0',
    trigger: 'assessment',
    alternatives,
    domains: ['depression'],
    proposedAt: at,
  });
  const ok = (alternatives: unknown[]) =>
    RematchProposed.data.safeParse(proposed(alternatives)).success;
  expect(ok([alt(80)])).toBe(true);
  expect(ok([alt(1), alt(2), alt(3)])).toBe(true);
  expect(ok([])).toBe(false);
  expect(ok([alt(1), alt(2), alt(3), alt(4)])).toBe(false);
  expect(ok([alt(50.5)])).toBe(false);
  expect(ok([alt(101)])).toBe(false);
});

test('join token claims need starts < ends and a hosted flag', () => {
  const claims = {
    iss: 'groups',
    aud: 'meet',
    sub: 'u',
    jti: '0190f3c2-7d5a-7b3e-8f4a-1234567890ab',
    iat: 1,
    exp: 121,
    occ: 'o',
    grp: 'g',
    name: 'Sam',
    role: 'participant',
    waitingRoom: 'everyone',
    capacity: 8,
    starts: 1000,
    ends: 4600,
    hosted: true,
  };
  expect(JoinTokenClaims.safeParse(claims).success).toBe(true);
  expect(JoinTokenClaims.safeParse({ ...claims, ends: 1000 }).success).toBe(false);
  expect(JoinTokenClaims.safeParse({ ...claims, hosted: undefined }).success).toBe(false);
  expect(JoinTokenClaims.safeParse({ ...claims, starts: undefined }).success).toBe(false);
});

test('join token claims reject a waiting room other than everyone and a 4th role', () => {
  const claims = {
    iss: 'groups',
    aud: 'meet',
    sub: 'u',
    jti: '0190f3c2-7d5a-7b3e-8f4a-1234567890ab',
    iat: 1,
    exp: 121,
    occ: 'o',
    grp: 'g',
    name: 'Sam',
    role: 'participant',
    waitingRoom: 'everyone',
    capacity: 8,
    starts: 1000,
    ends: 4600,
    hosted: false,
  };
  expect(JoinTokenClaims.safeParse(claims).success).toBe(true);
  expect(JoinTokenClaims.safeParse({ ...claims, waitingRoom: 'none' }).success).toBe(false);
  expect(JoinTokenClaims.safeParse({ ...claims, role: 'observer' }).success).toBe(false);
  expect(JoinTokenClaims.safeParse({ ...claims, iss: 'auth' }).success).toBe(false);
  expect(JoinTokenClaims.safeParse({ ...claims, aud: 'serenite-api' }).success).toBe(false);
  expect(JOIN_TOKEN_TTL_SECONDS).toBe(120);
  expect(JoinTokenClaims.safeParse({ ...claims, exp: claims.iat + 121 }).success).toBe(false);
});

test('every new event type matches EVENT_TYPE_RE and its stream subjects', () => {
  const defs = [
    GroupChanged,
    MembershipJoined,
    MembershipLeft,
    OccurrenceScheduled,
    OccurrenceRescheduled,
    OccurrenceCancelled,
    SupportOpened,
    SupportClaimed,
    SupportClosed,
    SupportMessage,
    RematchResolved,
    GroupsUserPurged,
    MatcherUserPurged,
    RematchProposed,
    OccurrencesTick,
    RematchTick,
  ];
  for (const { type, service } of defs) {
    expect(type).toMatch(EVENT_TYPE_RE);
    const stream = STREAMS.find((s) => s.name === service.toUpperCase());
    expect(stream?.subjects).toEqual([`${service}.>`]);
  }
});

test('rematch proposed domains must be assessment domain keys', () => {
  const ok = (domains: string[]) =>
    RematchProposed.data.safeParse({
      proposalId: 'p',
      userId: 'u',
      currentGroupId: 'g0',
      trigger: 'assessment',
      alternatives: [{ groupId: 'g', score: 80 }],
      domains,
      proposedAt: at,
    }).success;
  expect(ok(['selfWorth', 'sleep'])).toBe(true);
  expect(ok(['mood'])).toBe(false);
});

test('group changed capacity stays within 3 to 12', () => {
  const data = {
    groupId: 'g',
    status: 'active',
    seed: {},
    minBand: 'MILD',
    maxBand: 'MODERATE',
    capacity: 12,
    facilitatorId: null,
    facilitatorMissingSince: null,
  };
  for (const [capacity, ok] of [
    [3, true],
    [12, true],
    [2, false],
    [13, false],
  ] as const) {
    expect(GroupChanged.data.safeParse({ ...data, capacity }).success).toBe(ok);
  }
});
