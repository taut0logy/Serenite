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
  'eligibility.assessment_required': 403,
  'eligibility.unavailable': 503,
  'request.invalid': 400,
};

export const asProblem = (err: unknown): never => {
  if (err instanceof JoinRefusedError) {
    const { code, status } = refusalProblem(err.reason);
    throw new AppError(code, status);
  }
  throw err instanceof GroupError ? new AppError(err.code, status[err.code]) : err;
};
