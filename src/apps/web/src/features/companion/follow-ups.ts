import type { Notebook } from './companion-codec';

export const followUps = (book: Notebook, today: string): string[] =>
  book.notes
    .filter((n) => n.kind === 'plan' && !n.archived && n.date && n.date <= today)
    .map((n) => n.text);
