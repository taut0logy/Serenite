import type { EligibilitySnapshot } from '@serenite/contracts';
import type { GroupFacts } from '@serenite/matching';
import type { JoinRefusal } from './group-errors.js';

export interface EligibilitySource {
  // Null when the user has no completed assessment.
  get(userId: string): Promise<EligibilitySnapshot | null>;
}

export interface ActiveMembership {
  groupId: string;
  joinedAt: Date;
}

export interface MembershipStore {
  // Locks user then group; `decide` sees facts read under both locks and may refuse.
  join(req: {
    id: string;
    userId: string;
    groupId: string;
    replacing?: string;
    placement: 'direct' | 'rematch';
    now: Date;
    snapshot: EligibilitySnapshot;
    decide: (facts: {
      groupCount: number;
      isMember: boolean;
      leadsGroup: boolean;
      group: GroupFacts;
    }) => JoinRefusal | null;
  }): Promise<ActiveMembership & { id: string }>;
  leave(userId: string, groupId: string, now: Date, reason?: 'left' | 'rematched'): Promise<void>;
  mine(userId: string): Promise<ActiveMembership[]>;
  counts(groupIds: string[]): Promise<Map<string, number>>;
  isActive(userId: string, groupId: string): Promise<boolean>;
}
