import { expect, test } from 'vitest';
import {
  blankDraft,
  draftIssues,
  toBody,
} from '../src/features/admin/announcements/announcement-form';
import { cellText, grafanaUrl, localDate } from '../src/features/admin/overview/overview-cells';
import { KNOWN_PROBLEMS } from '../src/features/admin/problem-codes';

test('a suppressed count shows words and never a digit', () => {
  const text = cellText(null, 'Fewer than five', (n) => String(n));
  expect(text).toBe('Fewer than five');
  expect(text).not.toMatch(/\d/);
  expect(cellText(12, 'Fewer than five', (n) => String(n))).toBe('12');
});

test('the Grafana link is hidden unless a web address is set', () => {
  expect(grafanaUrl(undefined)).toBeNull();
  expect(grafanaUrl('')).toBeNull();
  expect(grafanaUrl('javascript:alert(1)')).toBeNull();
  expect(grafanaUrl('https://grafana.example')).toBe('https://grafana.example');
});

test('an announcement needs both languages, a place and a future time', () => {
  const now = new Date('2026-12-10T10:00:00Z');
  const full = { ...blankDraft(), titleEn: 'T', bodyEn: 'B', titleBn: 'শি', bodyBn: 'বা' };
  expect(draftIssues(full, now)).toEqual([]);
  expect(draftIssues({ ...full, bodyBn: ' ' }, now)).toEqual(['bodyBn']);
  expect(draftIssues({ ...full, titleEn: '', titleBn: '' }, now)).toEqual(['titleEn', 'titleBn']);
  expect(draftIssues({ ...full, channels: [] }, now)).toEqual(['channels']);
  expect(draftIssues({ ...full, sendAt: '2020-01-01T00:00' }, now)).toEqual(['sendAt']);
  expect(toBody(full, 'why')).toMatchObject({
    title: { en: 'T', bn: 'শি' },
    audience: 'members',
    reason: 'why',
  });
});

test('every new problem code has words in both languages', async () => {
  const en = (await import('../src/i18n/messages/en.json')).default.admin.problems;
  const bn = (await import('../src/i18n/messages/bn.json')).default.admin.problems;
  for (const code of KNOWN_PROBLEMS) {
    const key = code.replace(/\./g, '_');
    expect(en).toHaveProperty(key);
    expect(bn).toHaveProperty(key);
  }
});

test('a date-only week is a local calendar day', () => {
  const d = localDate('2026-12-07');
  expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 11, 7]);
});
