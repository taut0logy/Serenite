import type { GroupsPaths } from '@serenite/api-client';
import { authedApi } from '@/lib/api';
import { apiProblem } from '@/features/vault/api-problem';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';

const { groups } = authedApi;
const PAGE = 50;
const MAX_PAGES = 20;

export type Group = NonNullable<Awaited<ReturnType<typeof loadGroup>>>;
export type Occurrence = Awaited<ReturnType<typeof loadOccurrences>>['items'][number];
export type Facilitator = Awaited<ReturnType<typeof loadFacilitators>>[number];
type CreateBody = GroupsPaths['/v1/groups']['post']['requestBody']['content']['application/json'];
export type GroupFields = Omit<CreateBody, 'schedule'>;
export type Schedule = NonNullable<CreateBody['schedule']>;

export async function attempt<T>(run: () => Promise<T>): Promise<{ data: T } | { error: unknown }> {
  try {
    return { data: await run() };
  } catch (error) {
    redirectIfUnauthorized(error);
    return { error };
  }
}

export async function loadRoster(id: string) {
  const { data, error, response } = await groups.GET('/v1/groups/{id}/roster', {
    params: { path: { id } },
  });
  if (!data) throw apiProblem(error, response);
  return data;
}

export async function loadAllGroups() {
  const items = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const { data, error, response } = await groups.GET('/v1/groups', {
      params: { query: { limit: PAGE, ...(cursor && { cursor }) } },
    });
    if (!data) throw apiProblem(error, response);
    items.push(...data.items);
    if (!data.nextCursor) break;
    cursor = data.nextCursor;
  }
  return items;
}

export async function loadGroup(id: string) {
  const { data, error, response } = await groups.GET('/v1/groups/{id}', {
    params: { path: { id } },
  });
  if (data) return data;
  throw apiProblem(error, response);
}

export async function createGroup(key: string, body: GroupFields & { schedule?: Schedule | null }) {
  const { data, error, response } = await groups.POST('/v1/groups', {
    body,
    headers: { 'Idempotency-Key': key },
  });
  if (data) return data;
  throw apiProblem(error, response);
}

export async function updateGroup(
  key: string,
  id: string,
  expectedVersion: number,
  body: Partial<GroupFields>,
) {
  const { data, error, response } = await groups.PATCH('/v1/groups/{id}', {
    params: { path: { id } },
    body: { expectedVersion, ...body },
    headers: { 'Idempotency-Key': key },
  });
  if (data) return data;
  throw apiProblem(error, response);
}

export async function archiveGroup(key: string, id: string) {
  const { error, response } = await groups.DELETE('/v1/groups/{id}', {
    params: { path: { id } },
    headers: { 'Idempotency-Key': key },
  });
  if (error) throw apiProblem(error, response);
}

export async function loadFacilitators() {
  const { data, error, response } = await groups.GET('/v1/groups/facilitators');
  if (data) return data.items;
  throw apiProblem(error, response);
}

export async function assignFacilitator(id: string, userId: string | null) {
  const { data, error, response } = await groups.PUT('/v1/groups/{id}/facilitator', {
    params: { path: { id } },
    body: { userId },
  });
  if (data) return data;
  throw apiProblem(error, response);
}

export async function saveSchedule(id: string, schedule: Schedule | null, from: string) {
  const { data, error, response } = await groups.PUT('/v1/groups/{id}/schedule', {
    params: { path: { id } },
    body: { schedule, from },
  });
  if (data) return data;
  throw apiProblem(error, response);
}

export async function loadOccurrences(id: string, cursor?: string) {
  const { data, error, response } = await groups.GET('/v1/groups/{id}/occurrences', {
    params: { path: { id }, query: { limit: 10, ...(cursor && { cursor }) } },
  });
  if (data) return data;
  throw apiProblem(error, response);
}

export async function moveOccurrence(id: string, startsAt: Date, endsAt: Date) {
  const { data, error, response } = await groups.PATCH('/v1/groups/occurrences/{id}', {
    params: { path: { id } },
    body: { startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() },
  });
  if (data) return data;
  throw apiProblem(error, response);
}

export async function cancelOccurrence(id: string) {
  const { data, error, response } = await groups.POST('/v1/groups/occurrences/{id}/cancel', {
    params: { path: { id } },
  });
  if (data) return data;
  throw apiProblem(error, response);
}
