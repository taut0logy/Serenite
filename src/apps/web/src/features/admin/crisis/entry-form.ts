import type { CrisisEntry } from '@/features/crisis/crisis-source';

export const KINDS = ['emergency', 'crisis', 'health'] as const;
export type Kind = (typeof KINDS)[number];

export interface EntryDraft {
  id: string;
  nameEn: string;
  nameBn: string;
  number: string;
  kind: Kind;
  hours: string;
  noteEn: string;
  noteBn: string;
}

export type EntryIssue = 'nameEn' | 'nameBn' | 'number' | 'hours' | 'noteEn' | 'noteBn';

export const MAX_ENTRIES = 30;
const NUMBER = /^\+?[0-9][0-9 ()-]{1,24}$/;

export const blankEntry = (): EntryDraft => ({
  id: '',
  nameEn: '',
  nameBn: '',
  number: '',
  kind: 'crisis',
  hours: '',
  noteEn: '',
  noteBn: '',
});

export const fromEntry = (e: CrisisEntry): EntryDraft => ({
  id: e.id,
  nameEn: e.name.en,
  nameBn: e.name.bn,
  number: e.number,
  kind: e.kind,
  hours: e.hours ?? '',
  noteEn: e.note?.en ?? '',
  noteBn: e.note?.bn ?? '',
});

const filled = (v: string) => v.trim() !== '';

export function entryIssues(d: EntryDraft): EntryIssue[] {
  const issues: EntryIssue[] = [];
  if (!filled(d.nameEn) || d.nameEn.length > 120) issues.push('nameEn');
  if (!filled(d.nameBn) || d.nameBn.length > 120) issues.push('nameBn');
  if (!NUMBER.test(d.number.trim())) issues.push('number');
  if (d.hours.length > 120) issues.push('hours');
  const note = filled(d.noteEn) || filled(d.noteBn);
  if (note && (!filled(d.noteEn) || d.noteEn.length > 400)) issues.push('noteEn');
  if (note && (!filled(d.noteBn) || d.noteBn.length > 400)) issues.push('noteBn');
  return issues;
}

export type ListIssue = 'empty' | 'tooMany' | 'needsCrisisLine';

export function listIssue(drafts: EntryDraft[]): ListIssue | null {
  if (drafts.length === 0) return 'empty';
  if (drafts.length > MAX_ENTRIES) return 'tooMany';
  return drafts.some((d) => d.kind !== 'health') ? null : 'needsCrisisLine';
}

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);

export function toBody(drafts: EntryDraft[]) {
  const seen = new Set<string>();
  return drafts.map((d, index) => {
    let id = d.id || slug(d.nameEn) || 'entry';
    if (seen.has(id)) id = `${id}-${index + 1}`;
    seen.add(id);
    const hours = d.hours.trim();
    const note = filled(d.noteEn) ? { note: { en: d.noteEn.trim(), bn: d.noteBn.trim() } } : {};
    return {
      id,
      name: { en: d.nameEn.trim(), bn: d.nameBn.trim() },
      number: d.number.trim(),
      kind: d.kind,
      ...(hours && { hours }),
      ...note,
    };
  });
}
