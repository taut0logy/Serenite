import type { MeetingProjection } from './ports.js';

export const projectMeetingStarted = (
  deps: { meetings: MeetingProjection },
  e: { occurrenceId: string; startedAt: string },
) => deps.meetings.markLive(e.occurrenceId, new Date(e.startedAt));

export const projectMeetingEnded = (
  deps: { meetings: MeetingProjection },
  e: { occurrenceId: string; endedAt: string; reason: string },
) => deps.meetings.markEnded(e.occurrenceId, new Date(e.endedAt), e.reason);
