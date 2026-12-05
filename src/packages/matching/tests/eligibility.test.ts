import { expect, test } from 'vitest';
import { checkEligibility, requiresLead } from '../src/index.js';
import type { GroupFacts, MemberFacts, PlacementPolicy } from '../src/index.js';

const policy: PlacementPolicy = {
  levels: ['L0', 'L1', 'L2', 'L3'],
  leadRequiredFrom: 'L2',
  maxGroups: 3,
};
const member: MemberFacts = { level: 'L1', blocked: false, groupCount: 0, isMember: false };
const group: GroupFacts = {
  minLevel: 'L0',
  maxLevel: 'L1',
  capacity: 5,
  memberCount: 0,
  hasLead: false,
};

test('eligibility order: blocked beats full; band range inclusive; lead required from L2', () => {
  expect(checkEligibility(member, group, policy)).toBeNull();
  const full = { ...group, memberCount: 5 };
  expect(checkEligibility(member, full, policy)).toBe('full');
  expect(checkEligibility({ ...member, blocked: true, isMember: true }, full, policy)).toBe(
    'blocked',
  );
  expect(checkEligibility({ ...member, isMember: true, groupCount: 3 }, group, policy)).toBe(
    'already_member',
  );
  expect(checkEligibility({ ...member, groupCount: 3 }, { ...group, minLevel: 'L2' }, policy)).toBe(
    'member_limit',
  );
  expect(checkEligibility(member, { ...group, minLevel: 'L2', maxLevel: 'L3' }, policy)).toBe(
    'level_out_of_range',
  );
  expect(checkEligibility(member, { ...group, maxLevel: 'L2' }, policy)).toBe('lead_required');
  expect(checkEligibility(member, { ...group, maxLevel: 'L2', hasLead: true }, policy)).toBeNull();
  expect(requiresLead({ maxLevel: 'L1' }, policy)).toBe(false);
  expect(requiresLead({ maxLevel: 'L3' }, policy)).toBe(true);
});

test('unknown level throws', () => {
  expect(() => checkEligibility({ ...member, level: 'X' }, group, policy)).toThrow(RangeError);
  expect(() => requiresLead({ maxLevel: 'X' }, policy)).toThrow(RangeError);
});
