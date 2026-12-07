import type { EligibilitySource, MembershipStore } from './membership-ports.js';
import type { GroupStore } from './group-ports.js';
import type { IssuingScope, TokenSigner } from './join-token-ports.js';
import type { OccurrenceStore } from './occurrence-ports.js';
import type { Clock } from './pending-event.js';
import type { SuggestionStore } from './suggestion-ports.js';
import type { UserDirectory } from './user-ports.js';

export interface GroupDeps {
  groups: GroupStore;
  directory: UserDirectory;
  memberships: MembershipStore;
  occurrences: OccurrenceStore;
  clock: Clock;
  newId: () => string;
}

export interface JoinDeps extends GroupDeps {
  eligibility: EligibilitySource;
}

export interface SuggestionDeps extends JoinDeps {
  suggestions: SuggestionStore;
}

export interface JoinTokenDeps extends SuggestionDeps, IssuingScope {
  signer: TokenSigner;
}
