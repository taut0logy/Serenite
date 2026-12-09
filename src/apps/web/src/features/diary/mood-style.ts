import type { CSSProperties } from 'react';
import { MOODS, type Mood } from './diary-codec';

export const moodIndex = (mood: Mood) => MOODS.indexOf(mood);

const color = (mood: Mood) => `var(--mood-${moodIndex(mood) + 1})`;

export const filledStyle = (mood: Mood): CSSProperties => ({ backgroundColor: color(mood) });

export const hatchedStyle = (mood: Mood): CSSProperties => ({
  borderColor: color(mood),
  backgroundImage: `repeating-linear-gradient(45deg, ${color(mood)} 0 2px, transparent 2px 6px)`,
});
