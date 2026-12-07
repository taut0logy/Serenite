import type { PreferenceStore } from '../application/ports.js';
import { DEFAULT_CATEGORIES, withDefaults } from '../domain/preferences.js';
import type { Db } from './prisma.js';

export const createPreferenceStore = (db: Db): PreferenceStore => ({
  async get(userId) {
    const p = await db.preference.findUnique({ where: { userId } });
    return withDefaults(
      p && {
        categories: p.categories as never,
        quietHours: p.quietStart && p.quietEnd ? { start: p.quietStart, end: p.quietEnd } : null,
        timeZone: p.timeZone,
        locale: p.locale as 'en' | 'bn',
        version: p.version,
      },
    );
  },
  async save(userId, p, expectedVersion) {
    const changed = await db.$executeRaw`
      insert into preference (user_id, categories, quiet_start, quiet_end, time_zone, locale, version)
      values (${userId}, ${JSON.stringify(p.categories)}::jsonb, ${p.quietHours?.start ?? null},
        ${p.quietHours?.end ?? null}, ${p.timeZone}, ${p.locale}, ${p.version})
      on conflict (user_id) do update set categories = excluded.categories,
        quiet_start = excluded.quiet_start, quiet_end = excluded.quiet_end,
        time_zone = excluded.time_zone, locale = excluded.locale, version = excluded.version
      where preference.version = ${expectedVersion}`;
    return changed === 1;
  },
  async seedDefaults(userId, d) {
    const inserted = await db.$executeRaw`
      insert into preference (user_id, categories, time_zone, locale, version)
      values (${userId}, ${JSON.stringify(DEFAULT_CATEGORIES)}::jsonb, ${d.timeZone}, ${d.locale}, 0)
      on conflict (user_id) do nothing`;
    return inserted === 1;
  },
});
