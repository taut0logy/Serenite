import { authedApi } from '@/lib/api';
import { apiProblem } from '@/features/vault/api-problem';

const PAGE_SIZE = 10;

type Result<T> = { data?: T; error?: unknown; response: Response };

function unwrap<T>({ data, error, response }: Result<T>): T {
  if (data !== undefined) return data;
  throw apiProblem(error, response);
}

function ensureOk({ error, response }: Result<unknown>): void {
  if (!response.ok) throw apiProblem(error, response);
}

const keyed = (key: string) => ({ 'Idempotency-Key': key });

export const loadRecommendations = async () =>
  unwrap(await authedApi.matcher.GET('/v1/recommendations'));

export const loadGroups = async (cursor?: string, ids?: string[]) =>
  unwrap(
    await authedApi.groups.GET('/v1/groups', {
      params: {
        query: { limit: PAGE_SIZE, ...(cursor && { cursor }), ...(ids && { ids: ids.join(',') }) },
      },
    }),
  );

export const loadGroup = async (id: string) =>
  unwrap(await authedApi.groups.GET('/v1/groups/{id}', { params: { path: { id } } }));

export const loadMine = async () => unwrap(await authedApi.groups.GET('/v1/groups/me'));

export const loadSupportThread = async () =>
  unwrap(await authedApi.groups.GET('/v1/groups/support/me'));

export const joinGroup = async (id: string, key: string) =>
  unwrap(
    await authedApi.groups.POST('/v1/groups/{id}/members', {
      params: { path: { id } },
      headers: keyed(key),
    }),
  );

export const leaveGroup = async (id: string) =>
  ensureOk(
    await authedApi.groups.DELETE('/v1/groups/{id}/members/me', { params: { path: { id } } }),
  );

export const mintJoinToken = async (occurrenceId: string) =>
  unwrap(
    await authedApi.groups.POST('/v1/groups/occurrences/{id}/join-token', {
      params: { path: { id: occurrenceId } },
    }),
  );

export const loadSuggestion = async () =>
  unwrap(await authedApi.groups.GET('/v1/groups/suggestions/me'));

export const acceptSuggestion = async (
  id: string,
  groupId: string,
  leaveCurrent: boolean,
  key: string,
) =>
  unwrap(
    await authedApi.groups.POST('/v1/groups/suggestions/{id}/accept', {
      params: { path: { id } },
      body: { groupId, leaveCurrent },
      headers: keyed(key),
    }),
  );

export const dismissSuggestion = async (id: string) =>
  ensureOk(
    await authedApi.groups.POST('/v1/groups/suggestions/{id}/dismiss', {
      params: { path: { id } },
    }),
  );

export type GroupView = Awaited<ReturnType<typeof loadGroup>>;
export type Suggestion = NonNullable<Awaited<ReturnType<typeof loadSuggestion>>['suggestion']>;

export async function loadRecommended() {
  const recs = await loadRecommendations();
  const ids = recs.items.map((i) => i.groupId);
  const page = ids.length ? await loadGroups(undefined, ids) : { items: [] };
  const byId = new Map(page.items.map((g) => [g.id, g]));
  const items = recs.items.flatMap((i) => {
    const group = byId.get(i.groupId);
    return group ? [{ group, reasons: i.reasons }] : [];
  });
  return { status: recs.status, items };
}
