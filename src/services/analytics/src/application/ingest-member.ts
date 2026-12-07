import type { UserCreated } from '@serenite/contracts';
import { utcDay } from '../domain/days.js';
import type { Deps, Event } from './ports.js';

export const ingestMember = async ({ store, pseudo }: Deps, e: Event<typeof UserCreated>) => {
  const pid = pseudo.user(e.data.userId);
  if (await store.isPurged(pid)) return;
  await store.member({ pid, signupDay: utcDay(e.data.createdAt) });
};
