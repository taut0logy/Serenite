import { AppError } from '@serenite/service-kit';
import { NotifyError, type NotifyErrorCode } from '../application/ports.js';

const status: Record<NotifyErrorCode, number> = {
  'notify.version_conflict': 409,
  'notify.validation': 422,
  'notify.push_endpoint': 422,
  'notify.not_found': 404,
  'crisis.second_admin_required': 409,
  'crisis.invalid_state': 409,
  'notify.announcement_limit': 429,
  'notify.announcement_state': 409,
};

export const asProblem = (err: unknown): never => {
  throw err instanceof NotifyError ? new AppError(err.code, status[err.code]) : err;
};
