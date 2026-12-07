export interface Suggestion {
  id: string;
  userId: string;
  currentGroupId: string;
  trigger: 'assessment' | 'group_small' | 'facilitator_missing';
  alternatives: Array<{ groupId: string; score: number }>;
  domains: string[];
}

export interface SuggestionStore {
  store(s: Suggestion, createdAt: Date, now: Date): Promise<void>;
  pending(userId: string): Promise<Suggestion | null>;
  get(id: string, userId: string): Promise<(Suggestion & { status: string }) | null>;
  resolve(
    id: string,
    outcome: 'accepted' | 'dismissed',
    groupId: string | null,
    now: Date,
  ): Promise<boolean>;
  withdraw(userId: string, now: Date, currentGroupId?: string): Promise<void>;
}
