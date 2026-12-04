import { STATUS_CODES } from 'node:http';
import type { Problem } from '@serenite/contracts';

export class AppError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    readonly detail?: string,
  ) {
    super(code);
  }
}

export const isValidation = (err: unknown): boolean =>
  typeof err === 'object' && err !== null && 'validation' in err;

export function toProblem(err: unknown, instance: string): Problem {
  const [status, code, detail] =
    err instanceof AppError
      ? [err.status, err.code, err.detail]
      : isValidation(err)
        ? [400, 'request.invalid', (err as Error).message]
        : [500, 'internal', undefined];
  return {
    type: `urn:serenite:problem:${code}`,
    title: STATUS_CODES[status] ?? 'Error',
    status,
    code,
    ...(detail === undefined ? {} : { detail }),
    instance,
  };
}
