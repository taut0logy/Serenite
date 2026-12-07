import { authedApi } from '@/lib/api';
import { apiProblem } from '@/features/vault/api-problem';

export async function getResearchConsent() {
  const { data, error, response } = await authedApi.profile.GET('/v1/profile/research-consent');
  if (data) return data;
  throw apiProblem(error, response);
}

export async function setResearchConsent(consented: boolean) {
  const { data, error, response } = await authedApi.profile.PUT('/v1/profile/research-consent', {
    body: { consented },
  });
  if (data) return data;
  throw apiProblem(error, response);
}
