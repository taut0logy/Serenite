import type { TerminalReason } from '@serenite/contracts';
import type { MeetDeps } from './deps.js';
import { removeNow } from './depart.js';

export type RevokeScope = { groupId: string } | 'all';
export type RevokeReason = Extract<
  TerminalReason,
  'membership_ended' | 'paused' | 'account_deleted'
>;

export const revokeUser = (
  deps: MeetDeps,
  userId: string,
  scope: RevokeScope,
  reason: RevokeReason,
  now: Date,
): Promise<void> =>
  deps.locks.run(userId, async () => {
    const groupId = scope === 'all' ? null : scope.groupId;
    if (!(await deps.attendance.isPurged(userId))) {
      await deps.attendance.revoke(userId, groupId, reason, now);
    }
    const found = deps.registry.peerOfUser(userId);
    if (found && (!groupId || found.room.state.groupId === groupId)) {
      const { room, peerId } = found;
      await room.serial(async () => {
        room.denied.add(userId);
        const waiting = room.state.waiting.has(peerId);
        const channel = room.channels.get(peerId);
        if (waiting) room.channels.delete(peerId);
        else room.terminate(peerId, reason);
        await removeNow(deps, room, peerId, reason, now);
        channel?.close(4403, reason);
      });
    }
  });
