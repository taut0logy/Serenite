import type { GroupChanged } from '@serenite/contracts';
import { utcDay } from '../domain/days.js';
import type { Deps, Event } from './ports.js';

export const ingestGroup = ({ store }: Deps, e: Event<typeof GroupChanged>) =>
  store.group({
    groupId: e.data.groupId,
    status: e.data.status,
    capacity: e.data.capacity,
    version: e.aggregateVersion,
    day: utcDay(e.time),
  });
