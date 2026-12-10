import type { NotificationKind } from '@serenite/contracts';
import type { Category } from './preferences.js';

export interface KindSpec {
  category: Category;
  email: boolean;
  push: boolean;
  lifetimeMs: number;
  urgency: 'normal' | 'high';
  staff: boolean;
}

const MIN = 60_000;
const HOUR = 60 * MIN;

const spec = (category: Category, lifetimeMs: number, over: Partial<KindSpec> = {}): KindSpec => ({
  category,
  email: true,
  push: true,
  lifetimeMs,
  urgency: 'normal',
  staff: false,
  ...over,
});

const staff = { urgency: 'high', staff: true } as const;
const soon = { email: false, urgency: 'high' } as const;

export const KIND_SPEC: Record<NotificationKind, KindSpec> = {
  session_reminder_24h: spec('sessions', 12 * HOUR),
  session_reminder_15m: spec('sessions', 15 * MIN, soon),
  session_live: spec('sessions', 30 * MIN, soon),
  reassess_due: spec('checkins', 24 * HOUR),
  support_request: spec('staff', 24 * HOUR, staff),
  support_message: spec('staff', 24 * HOUR, staff),
  support_claimed: spec('support', 24 * HOUR),
  support_reply: spec('support', 24 * HOUR),
  rematch_proposed: spec('suggestions', 24 * HOUR),
  announcement: spec('announcements', 24 * HOUR, { push: false }),
  removed_by_staff: spec('support', 24 * HOUR, { email: false, push: false }),
  moved_by_staff: spec('support', 24 * HOUR, { email: false, push: false }),
};
