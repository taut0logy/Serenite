import {
  checkPreferences,
  withDefaults,
  type Category,
  type ChannelPrefs,
  type Preferences,
} from '../domain/preferences.js';
import { NotifyError, type PreferenceStore } from './ports.js';

type Update = Omit<Preferences, 'categories'> & {
  categories: Partial<Record<Exclude<Category, 'staff' | 'announcements'>, ChannelPrefs>> & {
    announcements?: ChannelPrefs | undefined;
    staff?: { push: boolean } | undefined;
  };
};

export async function seedPreferenceDefaults(
  store: PreferenceStore,
  userId: string,
  d: { locale: 'en' | 'bn'; timeZone: string },
): Promise<boolean> {
  if (checkPreferences({ quietHours: null, timeZone: d.timeZone }, false, false)) {
    throw new NotifyError('notify.validation');
  }
  return store.seedDefaults(userId, d);
}

export const getPreferences = (store: PreferenceStore, userId: string): Promise<Preferences> =>
  store.get(userId);

export async function updatePreferences(
  store: PreferenceStore,
  userId: string,
  isStaff: boolean,
  input: Update,
): Promise<Preferences> {
  if (checkPreferences(input, input.categories.staff !== undefined, isStaff)) {
    throw new NotifyError('notify.validation');
  }
  const current = await store.get(userId);
  if (current.version !== input.version) throw new NotifyError('notify.version_conflict');
  const next = withDefaults({
    ...input,
    categories: {
      ...current.categories,
      ...input.categories,
      announcements: input.categories.announcements ?? current.categories.announcements,
      staff: { ...current.categories.staff, ...input.categories.staff },
    },
    version: current.version + 1,
  });
  if (!(await store.save(userId, next, current.version))) {
    throw new NotifyError('notify.version_conflict');
  }
  return next;
}
