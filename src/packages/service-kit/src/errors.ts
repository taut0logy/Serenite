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

// Fastify's own 4xx errors (bad JSON, 413, 415) carry a statusCode.
export const clientStatus = (err: unknown): number | undefined => {
  const status = (err as { statusCode?: unknown } | null)?.statusCode;
  return typeof status === 'number' && Number.isInteger(status) && status >= 400 && status < 500
    ? status
    : undefined;
};

function classify(err: unknown): [number, string, string | undefined] {
  if (err instanceof AppError) return [err.status, err.code, err.detail];
  if (isValidation(err)) return [400, 'request.invalid', (err as Error).message];
  const status = clientStatus(err);
  return status === undefined
    ? [500, 'internal', undefined]
    : [status, 'request.invalid', undefined];
}

export function toProblem(err: unknown, instance: string): Problem {
  const [status, code, detail] = classify(err);
  return {
    type: `urn:serenite:problem:${code}`,
    title: STATUS_CODES[status] ?? 'Error',
    status,
    code,
    ...(detail === undefined ? {} : { detail }),
    instance,
  };
}
