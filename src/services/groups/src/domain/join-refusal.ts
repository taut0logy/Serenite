import type { Ineligibility } from '@serenite/matching';

const problems: Record<Ineligibility | 'leads_group', { code: string; status: number }> = {
  blocked: { code: 'eligibility.risk_escalated', status: 403 },
  already_member: { code: 'group.already_member', status: 409 },
  member_limit: { code: 'group.limit_reached', status: 409 },
  level_out_of_range: { code: 'eligibility.band_out_of_range', status: 403 },
  lead_required: { code: 'group.facilitator_required', status: 409 },
  full: { code: 'group.full', status: 409 },
  leads_group: { code: 'group.leads_group', status: 409 },
};

export const refusalProblem = (
  reason: Ineligibility | 'leads_group',
): { code: string; status: number } => problems[reason];
