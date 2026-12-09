import type { Priority } from '@serenite/assessment-banks';
import type { Note } from './companion-codec';

export type Band = 'MINIMAL' | 'MILD' | 'MODERATE' | 'SEVERE';

export interface SeedSource {
  overallSeverity: Band;
  riskEscalated: boolean;
  priorities: readonly string[];
}

export interface SeedText {
  band: (band: Band) => string;
  priority: (priority: Priority) => string;
}

const TOP = 2;

// Words only: bands and priority names, never scores or estimates.
export function seedNotes(latest: SeedSource | null, text: SeedText, today: string): Note[] {
  if (!latest) return [];
  const note = (id: string, kind: Note['kind'], body: string): Note => ({
    id,
    kind,
    text: body,
    date: null,
    source: 'seed',
    lastReferenced: today,
    archived: false,
  });
  const notes: Note[] = [];
  if (!latest.riskEscalated)
    notes.push(note('seed-band', 'hard', text.band(latest.overallSeverity)));
  latest.priorities
    .slice(0, TOP)
    .forEach((p, i) =>
      notes.push(note(`seed-priority-${i + 1}`, 'goal', text.priority(p as Priority))),
    );
  return notes;
}
