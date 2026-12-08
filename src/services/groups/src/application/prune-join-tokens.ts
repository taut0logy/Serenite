import { TOKEN_LOG_KEPT_MS } from '../domain/token-window.js';
import type { JoinTokenLog } from './join-token-ports.js';

export const pruneJoinTokens = (log: JoinTokenLog, now: Date): Promise<void> =>
  log.pruneBefore(new Date(now.getTime() - TOKEN_LOG_KEPT_MS));
