import { authedApi } from '@/lib/api';
import { withStepUp } from '../admin/step-up';
import { unwrap } from '../companion/companion-api';
import type { DraftRow } from './draft-table';

export const rulesApi = {
  list: () =>
    withStepUp(async () =>
      unwrap(await authedApi.assistant.GET('/v1/assistant/admin/rule-sets')),
    ).then((body) => body.ruleSets),

  createDraft: (entries: DraftRow[]) =>
    withStepUp(async () =>
      unwrap(
        await authedApi.assistant.POST('/v1/assistant/admin/rule-sets', { body: { entries } }),
      ),
    ),

  signOff: (version: number) =>
    withStepUp(async () =>
      unwrap(
        await authedApi.assistant.POST('/v1/assistant/admin/rule-sets/{version}/sign-off', {
          params: { path: { version } },
        }),
      ),
    ),
};

export type RuleSet = Awaited<ReturnType<typeof rulesApi.list>>[number];
