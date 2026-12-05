import type { ProfilePaths } from '@serenite/api-client';
import { authedApi } from '@/lib/api';
import { apiProblem } from '@/features/vault/api-problem';

const PAGE_SIZE = 10;

export type ContributionBody =
  ProfilePaths['/v1/profile/calibration/contributions']['post']['requestBody']['content']['application/json'];

function unwrap<T>({
  data,
  error,
  response,
}: {
  data?: T;
  error?: unknown;
  response: Response;
}): T {
  if (data) return data;
  throw apiProblem(error, response);
}

export async function loadHistory(cursor?: string) {
  return unwrap(
    await authedApi.profile.GET('/v1/profile/assessments', {
      params: { query: { limit: PAGE_SIZE, ...(cursor && { cursor }) } },
    }),
  );
}

export async function loadComparison() {
  return unwrap(await authedApi.profile.GET('/v1/profile/comparison'));
}

export async function loadConsent() {
  return unwrap(await authedApi.profile.GET('/v1/profile/calibration/consent'));
}

export async function saveConsent(consented: boolean) {
  return unwrap(
    await authedApi.profile.PUT('/v1/profile/calibration/consent', { body: { consented } }),
  );
}

export async function postContribution(body: ContributionBody) {
  return unwrap(await authedApi.profile.POST('/v1/profile/calibration/contributions', { body }));
}
