import type pino from 'pino';
import type { JobStore, Signals } from '../application/ports.js';
import { runDue } from '../application/run-due.js';

export function startRunner(
  deps: { store: JobStore; at: string; signals: Signals; log: pino.Logger; clock?: () => Date },
  pollMs: number,
): { stop(): Promise<void> } {
  const clock = deps.clock ?? (() => new Date());
  let stopped = false;
  let wake: (() => void) | undefined;
  const loop = (async () => {
    while (!stopped) {
      try {
        const n = await runDue(deps, clock());
        if (n > 0) deps.log.info({ fired: n }, 'jobs fired');
      } catch (err) {
        deps.log.error({ err }, 'job pass failed');
      }
      if (!stopped) {
        await new Promise<void>((resolve) => {
          wake = resolve;
          setTimeout(resolve, pollMs).unref();
        });
      }
    }
  })();
  return {
    async stop() {
      stopped = true;
      wake?.();
      await loop;
    },
  };
}
