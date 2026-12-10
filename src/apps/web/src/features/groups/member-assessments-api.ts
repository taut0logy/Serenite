import { apiProblem } from '@/features/vault/api-problem';
import { authedApi } from '@/lib/api';

export async function loadMemberAssessments(userId: string) {
  const { data, error, response } = await authedApi.profile.GET(
    '/v1/profile/members/{userId}/assessments',
    { params: { path: { userId } } },
  );
  if (data) return data;
  throw apiProblem(error, response);
}
