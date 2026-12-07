import { type NotificationKind } from '@serenite/contracts';
import { KIND_SPEC } from './kinds.js';
import { inQuietHours } from './quiet-hours.js';

export const CATEGORIES = ['sessions', 'checkins', 'support', 'suggestions', 'staff'] as const;
export type Category = (typeof CATEGORIES)[number];

export interface ChannelPrefs {
  email: boolean;
  push: boolean;
}

export interface Preferences {
  categories: Record<Category, ChannelPrefs>;
  quietHours: { start: string; end: string } | null;
  timeZone: string;
  locale: 'en' | 'bn';
  version: number;
}

export const DEFAULT_CATEGORIES: Record<Category, ChannelPrefs> = {
  sessions: { email: true, push: true },
  checkins: { email: true, push: true },
  support: { email: false, push: true },
  suggestions: { email: false, push: false },
  staff: { email: true, push: true },
};

export function withDefaults(stored: Partial<Preferences> | null): Preferences {
  const categories = { ...DEFAULT_CATEGORIES };
  for (const c of CATEGORIES)
    categories[c] = { ...DEFAULT_CATEGORIES[c], ...stored?.categories?.[c] };
  categories.staff.email = true;
  return {
    categories,
    quietHours: stored?.quietHours ?? null,
    timeZone: stored?.timeZone ?? 'UTC',
    locale: stored?.locale ?? 'en',
    version: stored?.version ?? 0,
  };
}

export function planChannels(kind: NotificationKind, prefs: Preferences, now: Date): ChannelPrefs {
  const spec = KIND_SPEC[kind];
  const chosen = prefs.categories[spec.category];
  const quiet = !spec.staff && inQuietHours(prefs.quietHours, prefs.timeZone, now);
  return {
    email: spec.email && (spec.staff || chosen.email),
    push: spec.push && chosen.push && !quiet,
  };
}
