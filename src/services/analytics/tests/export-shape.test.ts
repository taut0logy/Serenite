import { expect, test } from 'vitest';
import { toExportMember } from '../src/domain/export-shape.js';

test('toExportMember keeps days and bands, turns signup into an ISO week and has no field outside R12', () => {
  const m = toExportMember(
    {
      pid: 'pid-1',
      signupDay: '2026-03-01',
      assessments: [{ day: '2026-03-02', band: 'MILD' }],
      memberships: [
        {
          groupId: 'g1',
          joinedDay: '2026-03-03',
          leftDay: null,
          leftReason: null,
          placement: 'direct',
          policyVersion: 'v1',
        },
      ],
      attendance: [{ groupId: 'g1', day: '2026-03-04' }],
      rematch: [{ day: '2026-03-05', outcome: 'accepted' }],
    },
    (kind, id) => `${kind}#${id}`,
  );
  expect(m).toEqual({
    kind: 'member',
    id: 'member#pid-1',
    signupWeek: '2026-W09',
    assessments: [{ day: '2026-03-02', band: 'MILD' }],
    memberships: [
      {
        group: 'group#g1',
        joined: '2026-03-03',
        left: null,
        leftReason: null,
        placement: 'direct',
        policyVersion: 'v1',
      },
    ],
    attendance: [{ group: 'group#g1', day: '2026-03-04' }],
    rematch: [{ day: '2026-03-05', outcome: 'accepted' }],
  });
});
