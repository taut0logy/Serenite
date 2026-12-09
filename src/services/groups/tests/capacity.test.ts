import { expect, test } from 'vitest';
import { createGroup } from '../src/application/create-group.js';
import { updateGroup } from '../src/application/update-group.js';
import type { Group, GroupDeps } from '../src/application/ports.js';

const group: Group = {
  id: 'g',
  name: 'n',
  description: '',
  tags: [],
  seed: {},
  minBand: 'MILD',
  maxBand: 'MODERATE',
  capacity: 8,
  waitlist: false,
  facilitatorId: null,
  facilitatorMissingSince: null,
  status: 'active',
  schedule: null,
  ruleVersion: 0,
  effectiveFrom: null,
  version: 1,
};
const deps = {
  groups: { get: () => Promise.resolve(group), create: () => Promise.resolve() },
  directory: {},
  memberships: { counts: () => Promise.resolve(new Map()), mine: () => Promise.resolve([]) },
  occurrences: { next: () => Promise.resolve(new Map()) },
  clock: () => new Date(),
  newId: () => 'g',
} as unknown as GroupDeps;

test('capacity outside 3 to 12 is refused by create and update, whatever the transport', async () => {
  for (const capacity of [2, 13, 15, 7.5]) {
    await expect(createGroup(deps, { ...group, capacity, schedule: null })).rejects.toThrow(
      'request.invalid',
    );
    await expect(updateGroup(deps, 'g', 1, { capacity })).rejects.toThrow('request.invalid');
  }
  await expect(
    createGroup(deps, { ...group, capacity: 12, schedule: null }),
  ).resolves.toBeDefined();
});
