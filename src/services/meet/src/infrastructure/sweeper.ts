import type { MeetDeps } from '../application/deps.js';
import { sweepMeetings } from '../application/sweep-meetings.js';

export function startSweeper(deps: MeetDeps, everyMs = 30_000): () => void {
  const run = () =>
    void sweepMeetings(deps, deps.clock()).catch((err: unknown) =>
      deps.log({ cause: (err as Error).name }, 'sweep failed'),
    );
  run();
  const timer = setInterval(run, everyMs);
  timer.unref();
  return () => clearInterval(timer);
}
