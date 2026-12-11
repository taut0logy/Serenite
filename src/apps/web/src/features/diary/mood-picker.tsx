'use client';

import { Annoyed, Frown, Laugh, Meh, Smile, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { MOODS, type Mood } from './diary-codec';

const FACES: Record<Mood, LucideIcon> = {
  very_low: Frown,
  low: Annoyed,
  okay: Meh,
  good: Smile,
  great: Laugh,
};

export function MoodFace({ mood, className }: { mood: Mood; className?: string }) {
  const Face = FACES[mood];
  return <Face aria-hidden className={className} />;
}

export function MoodPicker({
  value,
  onChange,
  disabled,
}: {
  value: Mood | null;
  onChange: (mood: Mood | null) => void;
  disabled?: boolean;
}) {
  const t = useTranslations('diary.mood');
  return (
    <div role="group" aria-label={t('label')} className="grid grid-cols-5 gap-1 sm:gap-2">
      {MOODS.map((mood) => (
        <button
          key={mood}
          type="button"
          disabled={disabled}
          aria-pressed={value === mood}
          onClick={() => onChange(value === mood ? null : mood)}
          className={cn(
            'grid min-h-touch min-w-0 justify-items-center gap-1 rounded-md border px-1 py-2 text-center text-xs outline-none transition-colors focus-visible:focus-ring disabled:opacity-50 sm:text-sm',
            value === mood
              ? 'border-foreground bg-accent font-semibold text-accent-foreground'
              : 'hover:bg-accent',
          )}
        >
          <MoodFace mood={mood} className="size-6" />
          <span className="break-words">{t(mood)}</span>
        </button>
      ))}
    </div>
  );
}
