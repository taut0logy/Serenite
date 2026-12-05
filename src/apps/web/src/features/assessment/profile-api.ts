import { authedApi } from '@/lib/api';
import { apiProblem } from '@/features/vault/api-problem';
import type { SubmitAssessmentBody } from './context';

const CLASSIFY_TIMEOUT_MS = 8000;

export async function loadStoredDraft() {
  const { data, error, response } = await authedApi.profile.GET('/v1/profile/assessment-draft');
  if (data) return data;
  if (response.status === 404) return null;
  throw apiProblem(error, response);
}

export async function saveStoredDraft(sittingId: string, expectedVersion: number, blob: string) {
  const { data, error, response } = await authedApi.profile.PUT('/v1/profile/assessment-draft', {
    body: { sittingId, expectedVersion, blob },
  });
  if (data) return data.version;
  throw apiProblem(error, response);
}

export async function deleteStoredDraft() {
  const { error, response } = await authedApi.profile.DELETE('/v1/profile/assessment-draft');
  if (error) throw apiProblem(error, response);
}

export async function postAssessment(submissionKey: string, body: SubmitAssessmentBody) {
  const { data, error, response } = await authedApi.profile.POST('/v1/profile/assessments', {
    body,
    headers: { 'Idempotency-Key': submissionKey },
  });
  if (data) return data;
  throw apiProblem(error, response);
}

export async function classifyText(itemId: string, text: string) {
  const { data, error, response } = await authedApi.profile.POST('/v1/profile/classify', {
    body: { itemId, text },
    signal: AbortSignal.timeout(CLASSIFY_TIMEOUT_MS),
  });
  if (data) return data;
  throw apiProblem(error, response);
}

export async function loadReassessment() {
  const { data, error, response } = await authedApi.profile.GET('/v1/profile/reassessment');
  if (data) return data;
  throw apiProblem(error, response);
}
