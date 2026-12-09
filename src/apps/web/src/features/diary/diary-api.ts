import { authedApi } from '@/lib/api';
import { apiProblem } from '@/features/vault/api-problem';
import { DiaryProblem } from './diary-problem';
import type { DiaryRecord, Kind } from './diary-codec';

function problemOf(error: unknown, response: Response) {
  const { code, status } = apiProblem(error, response);
  const extra = (error ?? {}) as { concern?: unknown; revision?: unknown };
  return new DiaryProblem(
    code,
    status,
    extra.concern === true,
    typeof extra.revision === 'number' ? extra.revision : null,
  );
}

function unwrap<T>({
  data,
  error,
  response,
}: {
  data?: T;
  error?: unknown;
  response: Response;
}): T {
  if (response.ok) return data as T;
  throw problemOf(error, response);
}

export type Precondition = { revision: number } | 'create';

const guard = (pre: Precondition) =>
  pre === 'create' ? { 'If-None-Match': '*' } : { 'If-Match': `"${pre.revision}"` };

export type Locale = 'en' | 'bn';

export const diaryApi = {
  analyze: async (text: string, today: string, locale: Locale) =>
    unwrap(await authedApi.diary.POST('/v1/diary/analyze', { body: { text, today, locale } })),

  analyzeRollup: async (kind: Kind, records: DiaryRecord[], locale: Locale) =>
    unwrap(
      await authedApi.diary.POST('/v1/diary/rollups/analyze', { body: { kind, records, locale } }),
    ),

  entries: async (from: string, to: string) =>
    unwrap(await authedApi.diary.GET('/v1/diary/entries', { params: { query: { from, to } } }))
      .entries,

  putEntry: async (
    id: string,
    body: { day: string; entry: string; record: string | null },
    pre: Precondition,
  ) =>
    unwrap(
      await authedApi.diary.PUT('/v1/diary/entries/{entry_id}', {
        params: { path: { entry_id: id } },
        body,
        headers: guard(pre),
      }),
    ),

  deleteEntry: async (id: string, revision: number) =>
    unwrap(
      await authedApi.diary.DELETE('/v1/diary/entries/{entry_id}', {
        params: { path: { entry_id: id } },
        headers: guard({ revision }),
      }),
    ),

  deleteAll: async () => unwrap(await authedApi.diary.DELETE('/v1/diary')),

  rollups: async (from: string, to: string) =>
    unwrap(await authedApi.diary.GET('/v1/diary/rollups', { params: { query: { from, to } } }))
      .rollups,

  due: async (today: string) =>
    unwrap(await authedApi.diary.GET('/v1/diary/rollups/due', { params: { query: { today } } }))
      .due,

  putRollup: async (kind: Kind, start: string, blob: string, pre: Precondition) =>
    unwrap(
      await authedApi.diary.PUT('/v1/diary/rollups/{kind}/{start}', {
        params: { path: { kind, start } },
        body: { blob },
        headers: guard(pre),
      }),
    ),
};

export type DiaryApi = typeof diaryApi;
export type StoredEntry = Awaited<ReturnType<DiaryApi['entries']>>[number];
