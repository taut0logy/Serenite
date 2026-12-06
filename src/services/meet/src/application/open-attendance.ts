import type { MeetDeps } from './deps.js';
import { MeetError, type Admission } from './ports.js';

const hasLivePeer = (deps: MeetDeps, userId: string): boolean => {
  const found = deps.registry.peerOfUser(userId);
  return !!found && found.room.state.peers.has(found.peerId);
};

// A leftover open row with no admitted peer is stale: close it once and retry.
export async function openAttendance(deps: MeetDeps, a: Admission, now: Date): Promise<string> {
  try {
    return await deps.attendance.open(a, now, []);
  } catch (err) {
    const stale = err instanceof MeetError && err.code === 'meet.already_in_meeting';
    if (!stale || hasLivePeer(deps, a.userId)) throw err;
    await deps.attendance.closeOpenOf(a.userId, now, 'disconnected');
    return deps.attendance.open(a, now, []);
  }
}
