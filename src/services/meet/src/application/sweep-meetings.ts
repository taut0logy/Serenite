import type { MeetDeps } from './deps.js';
import { endMeetingNow } from './end-meeting.js';

export async function sweepMeetings(deps: MeetDeps, now: Date): Promise<void> {
  for (const m of await deps.meetings.due(now)) {
    try {
      const room = deps.registry.get(m.occurrenceId);
      if (room) {
        await room.serial(() => endMeetingNow(deps, room, 'time_up', now));
      } else {
        await deps.meetings.markEnded(m.occurrenceId, now, 'time_up', []);
        deps.registry.forget(m.occurrenceId);
      }
    } catch (err) {
      deps.log({ cause: (err as Error).name }, 'sweep failed for a meeting');
    }
  }
  await deps.ledger.prune(now);
}
