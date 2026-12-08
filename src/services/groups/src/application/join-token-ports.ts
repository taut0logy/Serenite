import type { JoinTokenClaims } from '@serenite/contracts';
import type { ParticipationSource } from './occurrence-ports.js';

export interface TokenSigner {
  sign(claims: JoinTokenClaims): Promise<string>;
}

export interface JoinTokenLog {
  record(entry: {
    jti: string;
    userId: string;
    occurrenceId: string;
    issuedAt: Date;
  }): Promise<void>;
  pruneBefore(cutoff: Date): Promise<void>;
}

export interface IssuingScope {
  // Runs `fn` under the user's lock so the overlap check and the log write cannot race.
  issuing<T>(
    userId: string,
    fn: (log: JoinTokenLog & ParticipationSource) => Promise<T>,
  ): Promise<T>;
}
