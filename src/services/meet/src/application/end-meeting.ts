import type { TerminalReason } from '@serenite/contracts';
import { canModerate } from '../domain/admission.js';
import type { Conn, MeetDeps } from './deps.js';
import type { LiveRoom } from './live-room.js';
import { MeetError, type LeftReason, type Sfu } from './ports.js';
import { requirePeer } from './ready.js';
import { closeWithRetry } from './retry.js';

export async function endRoomNow(
  deps: MeetDeps,
  room: LiveRoom,
  terminal: TerminalReason,
  left: LeftReason,
  now: Date,
): Promise<void> {
  let failure: unknown;
  for (const x of [...room.extras.values()]) {
    x.cancelGrace?.();
    const id = x.attendanceId;
    if (!id) continue;
    try {
      await closeWithRetry(() => deps.attendance.close(id, now, left, []));
    } catch (err) {
      failure ??= err;
      deps.log({ cause: (err as Error).name }, 'attendance close failed at room end');
    }
  }
  await deps.registry.close(room.state.occurrenceId, terminal);
  if (failure) throw failure instanceof Error ? failure : new Error('room end failed');
}

export const endRoom = (
  deps: MeetDeps,
  room: LiveRoom,
  terminal: TerminalReason,
  left: LeftReason,
  now: Date,
): Promise<void> => room.serial(() => endRoomNow(deps, room, terminal, left, now));

export async function endMeetingNow(
  deps: MeetDeps,
  room: LiveRoom,
  by: 'facilitator' | 'time_up',
  now: Date,
): Promise<void> {
  const occ = room.state.occurrenceId;
  const timeUp = by === 'time_up';
  try {
    await deps.meetings.markEnded(occ, now, by, []);
  } catch (err) {
    if (!timeUp) throw err;
    deps.log({ cause: (err as Error).name }, 'markEnded failed at time up');
  }
  deps.registry.forget(occ);
  await endRoomNow(
    deps,
    room,
    timeUp ? 'time_up' : 'ended',
    timeUp ? 'time_up' : 'meeting_ended',
    now,
  );
}

export async function endMeeting(
  deps: MeetDeps,
  conn: Conn,
  now: Date,
): Promise<Record<string, never>> {
  const { room, peerId } = requirePeer(conn);
  await room.serial(async () => {
    if (!canModerate(room.state, peerId, 'end')) throw new MeetError('meet.forbidden');
    await endMeetingNow(deps, room, 'facilitator', now);
  });
  return {};
}

export function watchRoomLoss(deps: MeetDeps, sfu: Sfu): void {
  sfu.onRoomLost((occurrenceId) => {
    const room = deps.registry.get(occurrenceId);
    if (!room) return;
    endRoom(deps, room, 'media_failed', 'media_failed', deps.clock()).catch((err: unknown) =>
      deps.log({ cause: (err as Error).name }, 'room loss cleanup failed'),
    );
  });
}
