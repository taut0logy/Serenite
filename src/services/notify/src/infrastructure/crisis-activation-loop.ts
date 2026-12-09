import { setTimeout as sleep } from 'node:timers/promises';
import type pino from 'pino';
import { activateDue } from '../application/crisis-numbers.js';
import type { CrisisStore } from '../application/crisis-ports.js';

export function startCrisisActivation(
  store: CrisisStore,
  opts: { everyMs?: number; log: pino.Logger; clock?: () => Date },
): { stop(): Promise<void> } {
  const clock = opts.clock ?? (() => new Date());
  const ac = new AbortController();
  const loop = (async () => {
    while (!ac.signal.aborted) {
      try {
        await activateDue(store, clock());
      } catch (err) {
        opts.log.error({ err: (err as Error).name }, 'crisis activation failed');
      }
      await sleep(opts.everyMs ?? 60_000, undefined, { signal: ac.signal }).catch(() => undefined);
    }
  })();
  return {
    async stop() {
      ac.abort();
      await loop;
    },
  };
}
