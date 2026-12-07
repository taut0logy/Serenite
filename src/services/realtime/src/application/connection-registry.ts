import { RT_LIMITS } from '@serenite/contracts';
import { overCap } from '../domain/socket-limits.js';
import type { RtChannel } from './ports.js';

export function createConnectionRegistry() {
  const all = new Map<RtChannel, { userId: string; sessionId: string }>();
  const byUser = (userId: string): RtChannel[] =>
    [...all].filter(([, e]) => e.userId === userId).map(([c]) => c);
  return {
    add(userId: string, sessionId: string, channel: RtChannel): RtChannel | null {
      all.set(channel, { userId, sessionId });
      const mine = byUser(userId);
      if (!overCap(mine.length - 1, RT_LIMITS.socketsPerUser)) return null;
      all.delete(mine[0]!);
      return mine[0]!;
    },
    rebind(channel: RtChannel, sessionId: string): void {
      const e = all.get(channel);
      if (e) e.sessionId = sessionId;
    },
    remove: (channel: RtChannel): void => void all.delete(channel),
    byUser,
    bySession: (sessionId: string): RtChannel[] =>
      [...all].filter(([, e]) => e.sessionId === sessionId).map(([c]) => c),
    size: (): number => all.size,
  };
}
export type ConnectionRegistry = ReturnType<typeof createConnectionRegistry>;
