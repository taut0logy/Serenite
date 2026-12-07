import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { apiProblem } from '@/features/vault/api-problem';
import { authedApi } from '@/lib/api';

const PAGE_SIZE = 20;

type Result<T> = { data?: T; error?: unknown; response: Response };

async function send<T>(run: () => Promise<Result<T>>): Promise<Result<T>> {
  try {
    const result = await run();
    if (!result.response.ok) throw apiProblem(result.error, result.response);
    return result;
  } catch (error) {
    redirectIfUnauthorized(error);
    throw error;
  }
}

export const listInbox = async (cursor?: string) =>
  (
    await send(() =>
      authedApi.notify.GET('/v1/notifications', {
        params: { query: { limit: PAGE_SIZE, ...(cursor && { cursor }) } },
      }),
    )
  ).data!;

export const summary = async () =>
  (await send(() => authedApi.notify.GET('/v1/notifications/summary'))).data!;

export const markRead = async (target: string[] | 'all') => {
  await send(() =>
    authedApi.notify.POST('/v1/notifications/read', {
      body: target === 'all' ? { all: true } : { ids: target },
    }),
  );
};

export type InboxItem = Awaited<ReturnType<typeof listInbox>>['items'][number];
