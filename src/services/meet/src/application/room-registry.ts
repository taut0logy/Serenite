import type { TerminalReason } from '@serenite/contracts';
import { LiveRoom } from './live-room.js';
import type { Admission, Sfu } from './ports.js';

export interface RoomRegistry {
  get(occurrenceId: string): LiveRoom | undefined;
  open(admission: Admission): Promise<LiveRoom>;
  close(occurrenceId: string, reason: TerminalReason): Promise<void>;
  forget(occurrenceId: string): void;
  roomsOfGroup(groupId: string): LiveRoom[];
  peerOfUser(userId: string): { room: LiveRoom; peerId: string } | undefined;
}

export function createRoomRegistry(sfu: Sfu, mode: 'viewport' | 'all'): RoomRegistry {
  const rooms = new Map<string, LiveRoom>();
  const opening = new Map<string, Promise<LiveRoom>>();
  const denied = new Map<string, Set<string>>();
  return {
    get: (occurrenceId) => rooms.get(occurrenceId),
    open(a) {
      const live = rooms.get(a.occurrenceId);
      if (live) return Promise.resolve(live);
      const pending =
        opening.get(a.occurrenceId) ??
        sfu
          .openRoom(a.occurrenceId)
          .then((r) => {
            const set = denied.get(a.occurrenceId) ?? new Set<string>();
            denied.set(a.occurrenceId, set);
            const room = new LiveRoom(r, a, mode, set);
            rooms.set(a.occurrenceId, room);
            return room;
          })
          .finally(() => opening.delete(a.occurrenceId));
      opening.set(a.occurrenceId, pending);
      return pending;
    },
    async close(occurrenceId, reason) {
      const room = rooms.get(occurrenceId);
      if (!room) return;
      rooms.delete(occurrenceId);
      room.dispose();
      for (const id of [...room.channels.keys()]) room.terminate(id, reason);
      await room.sfu.close().catch(() => undefined);
    },
    roomsOfGroup: (groupId) => [...rooms.values()].filter((r) => r.state.groupId === groupId),
    forget: (occurrenceId) => void denied.delete(occurrenceId),
    peerOfUser(userId) {
      for (const room of rooms.values()) {
        const peer = [...room.state.peers.values()].find((p) => p.userId === userId);
        const waiting = [...room.state.waiting.values()].find((w) => w.userId === userId);
        const peerId = peer?.id ?? waiting?.peerId;
        if (peerId) return { room, peerId };
      }
      return undefined;
    },
  };
}
