import type { EligibilitySnapshot } from '@serenite/contracts';
import type { GroupFacts } from '@serenite/matching';
import type { JoinRefusal } from './group-errors.js';
import type { PendingEvent } from './pending-event.js';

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
    // An admin move flags both events and adds audit events in the same transaction.
    admin?: { audit: PendingEvent[] };
    now: Date;
    snapshot: EligibilitySnapshot;
    decide: (facts: {
      groupCount: number;
      isMember: boolean;
      leadsGroup: boolean;
      waitlist: boolean;
      group: GroupFacts;
    }) => JoinRefusal | null;
  }): Promise<ActiveMembership & { id: string }>;
  leave(userId: string, groupId: string, now: Date, reason?: 'left' | 'rematched'): Promise<void>;
  removeMember(userId: string, groupId: string, now: Date, audit: PendingEvent[]): Promise<void>;
  members(groupId: string): Promise<Array<{ userId: string; joinedAt: Date }>>;
  facilitates(facilitatorId: string, memberId: string): Promise<boolean>;
  mine(userId: string): Promise<ActiveMembership[]>;
  counts(groupIds: string[]): Promise<Map<string, number>>;
  isActive(userId: string, groupId: string): Promise<boolean>;
}
