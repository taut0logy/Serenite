import { setTimeout as sleep } from 'node:timers/promises';
import type pino from 'pino';
import { dispatch, type DispatchDeps } from '../application/dispatch.js';
import { sweep } from '../application/sweep.js';

const HOUR = 3_600_000;

export function startDispatcher(
  deps: DispatchDeps,
  opts: { everyMs: number; log: pino.Logger; clock?: () => Date },
): { stop(): Promise<void> } {
  const clock = opts.clock ?? (() => new Date());
  const ac = new AbortController();
  let lastSweep = 0;
  const loop = (async () => {
    while (!ac.signal.aborted) {
      let busy = false;
      try {
        busy = await dispatch(deps, clock());
        if (clock().getTime() - lastSweep >= HOUR) {
          lastSweep = clock().getTime();
          await sweep(deps.tasks, clock());
        }
      } catch (err) {
        opts.log.error({ err: (err as Error).name }, 'dispatch failed');
      }
      if (!busy) await sleep(opts.everyMs, undefined, { signal: ac.signal }).catch(() => undefined);
    }
  })();
  return {
    async stop() {
      ac.abort();
      await loop;
    },
  };
}
