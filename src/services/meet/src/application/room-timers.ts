import { warnAt } from '../domain/meeting-clock.js';
import type { MeetDeps } from './deps.js';
import { endMeetingNow, endRoomNow } from './end-meeting.js';
import type { LiveRoom } from './live-room.js';

const delay = (deps: MeetDeps, at: Date): number =>
  Math.max(0, at.getTime() - deps.clock().getTime());

const guarded = (deps: MeetDeps, room: LiveRoom, fn: () => Promise<void>): void => {
  room
    .serial(() => (deps.registry.get(room.state.occurrenceId) === room ? fn() : Promise.resolve()))
    .catch((err: unknown) => deps.log({ cause: (err as Error).name }, 'room timer failed'));
};

export function scheduleRoomTimers(deps: MeetDeps, room: LiveRoom): void {
  if (room.timed) return;
  room.timed = true;
  const at = (when: Date, fn: () => Promise<void>) =>
    room.cancels.push(deps.timers.after(delay(deps, when), () => guarded(deps, room, fn)));
  at(warnAt(room.ends, deps.endWarningMs), () => {
    room.warned = true;
    if (!room.absence) room.notice = { kind: 'time_warning', until: room.ends };
    room.bump();
    room.notify({
      notice: 'room.notice',
      data: { kind: 'time_warning', until: room.ends.toISOString() },
    });
    return Promise.resolve();
  });
  at(room.ends, () => endMeetingNow(deps, room, 'time_up', deps.clock()));
}

export function watchFacilitator(deps: MeetDeps, room: LiveRoom): void {
  const since = room.state.facilitatorAbsentSince;
  if (!since) {
    if (!room.absence) return;
    room.absence.cancel();
    room.absence = null;
    room.notice = room.warned ? { kind: 'time_warning', until: room.ends } : null;
    return;
  }
  if (room.absence) return;
  const until = new Date(since.getTime() + deps.facilitatorAbsenceMs);
  const handle = { cancel: () => undefined as void };
  room.absence = handle;
  room.notice = { kind: 'facilitator_absent', until };
  room.bump();
  room.notify({
    notice: 'room.notice',
    data: { kind: 'facilitator_absent', until: until.toISOString() },
  });
  handle.cancel = deps.timers.after(delay(deps, until), () =>
    guarded(deps, room, () =>
      room.absence === handle
        ? endRoomNow(deps, room, 'facilitator_absent', 'facilitator_absent', deps.clock())
        : Promise.resolve(),
    ),
  );
}
