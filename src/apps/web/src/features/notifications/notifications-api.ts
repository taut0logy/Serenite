import type { PreferencesBody } from './preferences-schema';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { apiProblem } from '@/features/vault/api-problem';
import { authedApi } from '@/lib/api';

const PAGE_SIZE = 20;

type Result<T> = { data?: T; error?: unknown; response: Response };

async function send<T>(run: () => Promise<Result<T>>, detour = true): Promise<Result<T>> {
  try {
    const result = await run();
    if (!result.response.ok) throw apiProblem(result.error, result.response);
    return result;
  } catch (error) {
    if (detour) redirectIfUnauthorized(error);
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

// The header loads the count on public pages too; a lapsed session there only hides the badge.
export const summary = async () =>
  (await send(() => authedApi.notify.GET('/v1/notifications/summary'), false)).data!;

export const markRead = async (target: string[] | 'all') => {
  await send(() =>
    authedApi.notify.POST('/v1/notifications/read', {
      body: target === 'all' ? { all: true } : { ids: target },
    }),
  );
};

export type InboxItem = Awaited<ReturnType<typeof listInbox>>['items'][number];

export const getPreferences = async () =>
  (await send(() => authedApi.notify.GET('/v1/notifications/preferences'))).data!;

export const savePreferences = async (body: PreferencesBody) =>
  (await send(() => authedApi.notify.PUT('/v1/notifications/preferences', { body }))).data!;

export const sendDefaults = async (locale: 'en' | 'bn', timeZone: string) => {
  await send(
    () =>
      authedApi.notify.PUT('/v1/notifications/preferences/defaults', {
        body: { locale, timeZone },
      }),
    false,
  );
};

export const pushKey = async () =>
  (await send(() => authedApi.notify.GET('/v1/notifications/push-key'))).data!.publicKey;

export const registerDevice = async (device: {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}) =>
  (
    await send(() =>
      authedApi.notify.POST('/v1/notifications/devices', {
        body: { kind: 'webpush', ...device },
      }),
    )
  ).data!.id;

export const removeDevice = async (id: string, detour = true) => {
  await send(
    () => authedApi.notify.DELETE('/v1/notifications/devices/{id}', { params: { path: { id } } }),
    detour,
  );
};

export type Preferences = Awaited<ReturnType<typeof getPreferences>>;
