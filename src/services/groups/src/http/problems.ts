import { AppError } from '@serenite/service-kit';
import { GroupError, type GroupErrorCode } from '../application/ports.js';

const status: Record<GroupErrorCode, number> = {
  'group.not_found': 404,
  'group.version_conflict': 409,
  'group.capacity_below_members': 409,
  'group.not_a_facilitator': 422,
  'group.invalid_schedule': 422,
  'request.invalid': 400,
};

export const asProblem = (err: unknown): never => {
  throw err instanceof GroupError ? new AppError(err.code, status[err.code]) : err;
};
