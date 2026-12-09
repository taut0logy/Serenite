import { AppError } from '@serenite/service-kit';
import { refusalProblem } from '../domain/join-refusal.js';
import { GroupError, JoinRefusedError, type GroupErrorCode } from '../application/ports.js';

const status: Record<GroupErrorCode, number> = {
  'group.not_found': 404,
  'group.version_conflict': 409,
  'group.capacity_below_members': 409,
  'group.not_a_facilitator': 422,
  'group.invalid_schedule': 422,
  'group.not_member': 404,
  'group.facilitator_required': 409,
  'group.facilitator_is_member': 409,
  'occurrence.not_found': 404,
  'occurrence.cancelled': 409,
  'occurrence.not_open': 409,
  'occurrence.ended': 409,
  'occurrence.overlap': 409,
  'occurrence.past': 409,
  'eligibility.risk_escalated': 403,
  'eligibility.assessment_required': 403,
  'eligibility.unavailable': 503,
  'suggestion.not_found': 404,
  'suggestion.not_pending': 409,
  'support.not_found': 404,
  'support.already_claimed': 409,
  'support.not_holder': 403,
  'support.closed': 409,
  'support.not_claimed': 409,
  'support.own_thread': 403,
  'support.rate_limited': 429,
  'support.not_a_responder': 422,
  'auth.forbidden': 403,
  'request.invalid': 400,
};

export const asProblem = (err: unknown): never => {
  if (err instanceof JoinRefusedError) {
    const { code, status } = refusalProblem(err.reason);
    throw new AppError(code, status);
  }
  throw err instanceof GroupError ? new AppError(err.code, status[err.code]) : err;
};
