import { AppError } from '@serenite/service-kit';
import { AnalyticsError, type AnalyticsErrorCode } from '../application/dlq-ports.js';

const status: Record<AnalyticsErrorCode, number> = {
  'analytics.dlq_not_found': 404,
  'analytics.dlq_unretryable': 422,
  'analytics.dlq_not_retryable': 409,
  'analytics.dlq_retry_too_soon': 409,
};

export const asProblem = (err: unknown): never => {
  throw err instanceof AnalyticsError ? new AppError(err.code, status[err.code]) : err;
};
