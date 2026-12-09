import type { DiaryEntrySaved } from '@serenite/contracts';
import type { Deps, Event } from './ports.js';

export const ingestDiary = async ({ store, pseudo }: Deps, e: Event<typeof DiaryEntrySaved>) => {
  const pid = pseudo.user(e.data.userId);
  if (await store.isPurged(pid)) return;
  await store.diaryDay({ pid, day: e.data.day });
};
