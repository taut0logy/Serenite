import { monthStart, weekStart } from './dates';
import { MOODS, type Kind, type Mood } from './diary-codec';

export type Scale = 'day' | Kind;

export interface MapEntry {
  day: string;
  userMood: Mood | null;
  aiMood: Mood | null;
  themes: string[];
}

export interface MapRollup {
  kind: Kind;
  start: string;
  mood: Mood | null;
  themes: string[];
}

export interface MapPoint {
  start: string;
  userMood?: Mood | undefined;
  aiMood?: Mood | undefined;
  disagree: boolean;
  themes: string[];
}

const startOf = (scale: Scale, day: string) =>
  scale === 'day' ? day : scale === 'week' ? weekStart(day) : monthStart(day);

const steps = (a?: Mood, b?: Mood) => (a && b ? Math.abs(MOODS.indexOf(a) - MOODS.indexOf(b)) : 0);

export function mapData(
  entries: MapEntry[],
  range: { from: string; to: string },
  scale: Scale,
  rollups: MapRollup[] = [],
): MapPoint[] {
  const groups = new Map<string, MapEntry[]>();
  for (const entry of entries) {
    if (entry.day < range.from || entry.day > range.to) continue;
    const start = startOf(scale, entry.day);
    groups.set(start, [...(groups.get(start) ?? []), entry]);
  }
  return [...groups]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([start, list]) => {
      const rollup = rollups.find((r) => r.kind === scale && r.start === start);
      const userMood = list.findLast((e) => e.userMood)?.userMood ?? undefined;
      const aiMood = rollup?.mood ?? list.findLast((e) => e.aiMood)?.aiMood ?? undefined;
      const themes = rollup?.themes ?? [...new Set(list.flatMap((e) => e.themes))];
      return { start, userMood, aiMood, disagree: steps(userMood, aiMood) >= 2, themes };
    });
}
