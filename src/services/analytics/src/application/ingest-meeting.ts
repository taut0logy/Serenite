import type { MeetingEnded, MeetingStarted } from '@serenite/contracts';
import type { Deps, Event } from './ports.js';

export const ingestMeetingStarted = ({ store }: Deps, e: Event<typeof MeetingStarted>) =>
  store.meeting({
    occurrenceId: e.data.occurrenceId,
    groupId: e.data.groupId,
    at: e.data.startedAt,
    phase: 'started',
  });

export const ingestMeetingEnded = ({ store }: Deps, e: Event<typeof MeetingEnded>) =>
  store.meeting({
    occurrenceId: e.data.occurrenceId,
    groupId: e.data.groupId,
    at: e.data.endedAt,
    phase: 'ended',
  });
