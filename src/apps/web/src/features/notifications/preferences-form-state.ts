import type { Preferences } from './notifications-api';
import type { PreferencesBody } from './preferences-schema';

export const CATEGORIES = [
  'sessions',
  'checkins',
  'support',
  'suggestions',
  'announcements',
  'staff',
] as const;
export type Category = (typeof CATEGORIES)[number];
export type Channels = { email: boolean; push: boolean };
export interface FormState {
  categories: Record<Category, Channels>;
  quiet: { on: boolean; start: string; end: string };
}

const OFF: Channels = { email: false, push: false };
const NONE = {
  sessions: OFF,
  checkins: OFF,
  support: OFF,
  suggestions: OFF,
  announcements: OFF,
  staff: OFF,
};

export function fromServer(p: Preferences, draft: Partial<FormState> | null = null): FormState {
  const { quietHours } = p;
  const saved: FormState = {
    categories: { ...NONE, ...p.categories },
    quiet: {
      on: quietHours !== null,
      start: quietHours?.start ?? '22:00',
      end: quietHours?.end ?? '07:00',
    },
  };
  if (!draft) return saved;
  return {
    categories: { ...saved.categories, ...draft.categories },
    quiet: { ...saved.quiet, ...draft.quiet },
  };
}

export function toBody(
  state: FormState,
  meta: { staff: boolean; version: number; locale: 'en' | 'bn'; timeZone: string },
): PreferencesBody {
  const { staff, ...rest } = state.categories;
  const { on, start, end } = state.quiet;
  return {
    categories: { ...rest, ...(meta.staff && { staff: { push: staff.push } }) },
    quietHours: on ? { start, end } : null,
    timeZone: meta.timeZone,
    locale: meta.locale,
    version: meta.version,
  };
}
