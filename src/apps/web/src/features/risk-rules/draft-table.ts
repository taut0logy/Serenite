export const LEVELS = [1, 2, 3] as const;
export const LANGS = ['en', 'bn'] as const;
export type Level = (typeof LEVELS)[number];
export type Lang = (typeof LANGS)[number];

export interface DraftRow {
  id: string;
  level: Level;
  lang: Lang;
  pattern: string;
}

export type DraftIssue = 'empty' | 'tooMany' | 'blankPhrase' | 'longPhrase' | 'duplicate';

export const MAX_ROWS = 500;
export const MAX_PATTERN = 200;

const fold = (s: string) => s.trim().normalize('NFC').toLowerCase();

export function checkDraft(
  rows: readonly DraftRow[],
): { ok: true; entries: DraftRow[] } | { ok: false; issue: DraftIssue; row: number | null } {
  if (rows.length === 0) return { ok: false, issue: 'empty', row: null };
  if (rows.length > MAX_ROWS) return { ok: false, issue: 'tooMany', row: null };
  const seen = new Set<string>();
  for (const [i, r] of rows.entries()) {
    const pattern = r.pattern.trim();
    if (!pattern) return { ok: false, issue: 'blankPhrase', row: i };
    if (pattern.length > MAX_PATTERN) return { ok: false, issue: 'longPhrase', row: i };
    const key = `${r.lang}|${fold(pattern)}`;
    if (seen.has(key)) return { ok: false, issue: 'duplicate', row: i };
    seen.add(key);
  }
  return { ok: true, entries: rows.map((r) => ({ ...r, pattern: r.pattern.trim() })) };
}

export function addRow(rows: readonly DraftRow[], lang: Lang = 'en'): DraftRow[] {
  const n = rows.reduce((m, r) => Math.max(m, Number(/-(\d+)$/.exec(r.id)?.[1] ?? 0)), 0) + 1;
  return [...rows, { id: `${lang}-new-${n}`, level: 2, lang, pattern: '' }];
}
