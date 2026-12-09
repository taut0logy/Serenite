import { authedApi } from '@/lib/api';
import { unwrap } from '../companion/companion-api';
import type { DraftRow } from './draft-table';

export const rulesApi = {
  list: async () => unwrap(await authedApi.assistant.GET('/v1/assistant/admin/rule-sets')).ruleSets,

  createDraft: async (entries: DraftRow[]) =>
    unwrap(await authedApi.assistant.POST('/v1/assistant/admin/rule-sets', { body: { entries } })),

  signOff: async (version: number) =>
    unwrap(
      await authedApi.assistant.POST('/v1/assistant/admin/rule-sets/{version}/sign-off', {
        params: { path: { version } },
      }),
    ),
};

export type RuleSet = Awaited<ReturnType<typeof rulesApi.list>>[number];
