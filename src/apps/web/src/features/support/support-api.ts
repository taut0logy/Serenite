import { authedApi } from '@/lib/api';
import { apiProblem } from '@/features/vault/api-problem';

export const QUEUE_LIMIT = 100;
export const MESSAGE_WINDOW = 200;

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

const path = (id: string) => ({ params: { path: { id } } });

export async function loadMine() {
  return unwrap(await authedApi.groups.GET('/v1/groups/support/me', {})).thread ?? null;
}

export async function loadThread(id: string) {
  return unwrap(await authedApi.groups.GET('/v1/groups/support/threads/{id}', path(id)));
}

export async function loadQueue() {
  return unwrap(
    await authedApi.groups.GET('/v1/groups/support/threads', {
      params: { query: { limit: QUEUE_LIMIT } },
    }),
  );
}

export async function claimThread(id: string) {
  return unwrap(await authedApi.groups.POST('/v1/groups/support/threads/{id}/claim', path(id)));
}

export async function closeThread(id: string) {
  return unwrap(await authedApi.groups.POST('/v1/groups/support/threads/{id}/close', path(id)));
}

export async function sendMessage(id: string, text: string, key: string) {
  return unwrap(
    await authedApi.groups.POST('/v1/groups/support/threads/{id}/messages', {
      ...path(id),
      body: { text },
      headers: { 'Idempotency-Key': key },
    }),
  );
}

export type Thread = NonNullable<Awaited<ReturnType<typeof loadMine>>>;
export type QueueItem = Awaited<ReturnType<typeof loadQueue>>['items'][number];
