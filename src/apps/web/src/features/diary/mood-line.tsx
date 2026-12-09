'use client';

import { cn } from '@/lib/utils';
import { MOODS } from './diary-codec';
import { filledStyle, hatchedStyle, moodIndex } from './mood-style';
import { MoodFace } from './mood-picker';
import type { MapPoint, Scale } from './map-data';
import { usePointLabel } from './map-labels';

const DAY = 86_400_000;
const time = (day: string) => Date.parse(`${day}T00:00:00Z`);
const top = (index: number) => `${100 - (index / (MOODS.length - 1)) * 100}%`;

export function MoodLine({
  points,
  from,
  to,
  scale,
  theme,
}: {
  points: MapPoint[];
  from: string;
  to: string;
  scale: Scale;
  theme: string | null;
}) {
  const labelOf = usePointLabel(scale);
  const span = Math.max(time(to) - time(from), DAY);
  const placed = points.flatMap((point) => {
    const mood = point.userMood ?? point.aiMood;
    if (!mood) return [];
    const x = 4 + ((time(point.start) - time(from)) / span) * 92;
    return [{ point, mood, x, y: 100 - (moodIndex(mood) / (MOODS.length - 1)) * 100 }];
  });

  return (
    <div className="flex h-56 gap-2 py-3">
      <div aria-hidden className="relative w-6 shrink-0">
        {MOODS.map((mood) => (
          <span
            key={mood}
            style={{ top: top(moodIndex(mood)) }}
            className="absolute left-0 -translate-y-1/2"
          >
            <MoodFace mood={mood} className="size-5" />
          </span>
        ))}
      </div>
      <div className="relative min-w-0 flex-1 border-l">
        <svg
          aria-hidden
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 size-full overflow-visible text-muted-foreground"
        >
          {placed.slice(1).map((b, i) => {
            const a = placed[i]!;
            return (
              <path
                key={b.point.start}
                d={`M ${a.x} ${a.y} L ${b.x} ${b.y}`}
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
                strokeDasharray={!a.point.userMood || !b.point.userMood ? '4 4' : undefined}
              />
            );
          })}
        </svg>
        {placed.map(({ point, mood, x, y }) => (
          <span
            key={point.start}
            role="img"
            aria-label={labelOf(point.start, point)}
            style={{
              left: `${x}%`,
              top: `${y}%`,
              ...(point.userMood ? filledStyle(mood) : hatchedStyle(mood)),
            }}
            className={cn(
              'absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2',
              point.userMood && 'border-foreground/60',
              theme && !point.themes.includes(theme) && 'opacity-30',
            )}
          >
            {point.disagree && (
              <span className="absolute -top-1 -right-1 size-2 rounded-full bg-foreground" />
            )}
          </span>
        ))}
      </div>
    </div>
  );
}
