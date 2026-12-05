import type { Ineligibility } from '@serenite/matching';
import { expect, test } from 'vitest';
import { refusalProblem } from '../src/domain/join-refusal.js';

test('refusalProblem maps every Ineligibility to its code and status', () => {
  const expected: Record<Ineligibility, [string, number]> = {
    blocked: ['eligibility.risk_escalated', 403],
    already_member: ['group.already_member', 409],
    member_limit: ['group.limit_reached', 409],
    level_out_of_range: ['eligibility.band_out_of_range', 403],
    lead_required: ['group.facilitator_required', 409],
    full: ['group.full', 409],
  };
  for (const [reason, [code, status]] of Object.entries(expected)) {
    expect(refusalProblem(reason as Ineligibility)).toEqual({ code, status });
  }
});
