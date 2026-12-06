import type { MeetDeps } from '../application/deps.js';
import { sweepMeetings } from '../application/sweep-meetings.js';

export function startSweeper(deps: MeetDeps, everyMs = 30_000): () => Promise<void> {
  let running: Promise<void> | null = null;
  const run = () => {
    running ??= sweepMeetings(deps, deps.clock())
      .catch((err: unknown) => deps.log({ cause: (err as Error).name }, 'sweep failed'))
      .finally(() => (running = null));
  };
  run();
  const timer = setInterval(run, everyMs);
  timer.unref();
  return async () => {
    clearInterval(timer);
    await running;
  };
}
