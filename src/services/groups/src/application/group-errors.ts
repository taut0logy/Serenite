import type { Ineligibility } from '@serenite/matching';

export type GroupErrorCode =
  | 'group.not_found'
  | 'group.version_conflict'
  | 'group.capacity_below_members'
  | 'group.not_a_facilitator'
  | 'group.invalid_schedule'
  | 'group.not_member'
  | 'group.facilitator_required'
  | 'group.facilitator_is_member'
  | 'occurrence.not_found'
  | 'occurrence.cancelled'
  | 'occurrence.not_open'
  | 'occurrence.ended'
  | 'occurrence.overlap'
  | 'occurrence.past'
  | 'eligibility.risk_escalated'
  | 'eligibility.assessment_required'
  | 'eligibility.unavailable'
  | 'suggestion.not_found'
  | 'suggestion.not_pending'
  | 'support.not_found'
  | 'support.already_claimed'
  | 'support.not_holder'
  | 'support.closed'
  | 'support.not_claimed'
  | 'support.own_thread'
  | 'support.rate_limited'
  | 'support.not_a_responder'
  | 'auth.forbidden'
  | 'request.invalid';

export class GroupError extends Error {
  constructor(readonly code: GroupErrorCode) {
    super(code);
  }
}

export class VersionConflictError extends GroupError {
  constructor() {
    super('group.version_conflict');
  }
}

export class CapacityBelowMembersError extends GroupError {
  constructor() {
    super('group.capacity_below_members');
  }
}

export type JoinRefusal = Ineligibility | 'leads_group';

export class JoinRefusedError extends Error {
  constructor(readonly reason: JoinRefusal) {
    super(reason);
  }
}

export class EligibilityUnavailableError extends GroupError {
  constructor() {
    super('eligibility.unavailable');
  }
}
