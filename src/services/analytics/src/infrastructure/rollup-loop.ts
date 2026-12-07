import { runRollup } from '../application/run-rollup.js';
import type { RollupDeps } from '../application/ports.js';

export function startRollupLoop(
  deps: RollupDeps,
  everyMs: number,
  now: () => Date = () => new Date(),
): { stop(): Promise<void> } {
  let running: Promise<void> = Promise.resolve();
  const pass = (): void => {
    running = running.then(() => runRollup(deps, now())).catch(() => undefined);
  };
  pass();
  const timer = setInterval(pass, everyMs);
  return {
    async stop() {
      clearInterval(timer);
      await running;
    },
  };
}
