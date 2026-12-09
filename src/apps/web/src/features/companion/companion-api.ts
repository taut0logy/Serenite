import { authedApi } from '@/lib/api';
import { apiProblem } from '@/features/vault/api-problem';
import type { Line, Notebook } from './companion-codec';
import type { Voice } from './voices';
import { CompanionProblem } from './companion-problem';

export interface Persona {
  name: string;
  nameAlt: string;
  voice: Voice;
  language: 'bn' | 'en' | 'mixed';
  tone: 'gentle' | 'direct';
  diaryLink: boolean;
}

function problemOf(error: unknown, response: Response) {
  const { code, status } = apiProblem(error, response);
  const revision = (error as { revision?: unknown } | undefined)?.revision;
  return new CompanionProblem(code, status, typeof revision === 'number' ? revision : null);
}

export function unwrap<T>({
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

async function orNull<T>(run: () => Promise<{ data?: T; error?: unknown; response: Response }>) {
  const result = await run();
  if (result.response.status === 404) return null;
  return unwrap(result);
}

export type Precondition = { revision: number } | 'create';

const guard = (pre: Precondition) =>
  pre === 'create' ? { 'If-None-Match': '*' } : { 'If-Match': `"${pre.revision}"` };

export const companionApi = {
  persona: () => orNull(() => authedApi.assistant.GET('/v1/assistant/persona')),

  putPersona: async (body: Persona) =>
    unwrap(await authedApi.assistant.PUT('/v1/assistant/persona', { body })),

  notebook: () => orNull(() => authedApi.assistant.GET('/v1/assistant/notebook')),

  putNotebook: async (blob: string, pre: Precondition) =>
    unwrap(
      await authedApi.assistant.PUT('/v1/assistant/notebook', {
        body: { blob },
        headers: guard(pre),
      }),
    ),

  createConversation: async () =>
    unwrap(await authedApi.assistant.POST('/v1/assistant/conversations')).id,

  conversations: async () =>
    unwrap(await authedApi.assistant.GET('/v1/assistant/conversations', { params: { query: {} } }))
      .conversations,

  putTurn: async (id: string, seq: number, blob: string) =>
    unwrap(
      await authedApi.assistant.PUT('/v1/assistant/conversations/{conversation_id}/turns/{seq}', {
        params: { path: { conversation_id: id, seq } },
        body: { blob },
      }),
    ),

  recentConversations: async (since: string) =>
    unwrap(
      await authedApi.assistant.GET('/v1/assistant/conversations', {
        params: { query: { since } },
      }),
    ).conversations,

  deleteConversation: async (id: string) =>
    unwrap(
      await authedApi.assistant.DELETE('/v1/assistant/conversations/{conversation_id}', {
        params: { path: { conversation_id: id } },
      }),
    ),

  deleteAll: async () => unwrap(await authedApi.assistant.DELETE('/v1/assistant')),

  turns: async (id: string) =>
    unwrap(
      await authedApi.assistant.GET('/v1/assistant/conversations/{conversation_id}/turns', {
        params: { path: { conversation_id: id } },
      }),
    ).turns,

  memoryPass: async (conversationId: string, transcript: Line[], notebook: Notebook) =>
    unwrap(
      await authedApi.assistant.POST('/v1/assistant/memory/pass', {
        body: { conversationId, transcript, notebook },
      }),
    ).notebook,
};

export type CompanionApi = typeof companionApi;
