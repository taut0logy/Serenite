import { setTimeout as sleep } from 'node:timers/promises';
import type pino from 'pino';
import { sendDue } from '../application/announcements.js';
import type { AnnouncementStore } from '../application/announcement-ports.js';

export function startAnnouncementLoop(
  store: AnnouncementStore,
  opts: { everyMs?: number; log: pino.Logger; clock?: () => Date },
): { stop(): Promise<void> } {
  const clock = opts.clock ?? (() => new Date());
  const ac = new AbortController();
  const loop = (async () => {
    while (!ac.signal.aborted) {
      try {
        await sendDue(store, clock(), (err) =>
          opts.log.error({ err: (err as Error).name }, 'announcement send failed'),
        );
      } catch (err) {
        opts.log.error({ err: (err as Error).name }, 'announcement send failed');
      }
      await sleep(opts.everyMs ?? 30_000, undefined, { signal: ac.signal }).catch(() => undefined);
    }
  })();
  return {
    async stop() {
      ac.abort();
      await loop;
    },
  };
}
