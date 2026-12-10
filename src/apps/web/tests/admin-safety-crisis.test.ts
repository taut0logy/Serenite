import { expect, test, vi } from 'vitest';
import {
  fallbackId,
  loadCrisisEntries,
  packageEntries,
  parseCrisis,
} from '../src/features/crisis/crisis-source';
import {
  blankEntry,
  entryIssues,
  listIssue,
  toBody,
  type EntryDraft,
} from '../src/features/admin/crisis/entry-form';
import { queueRows } from '../src/features/admin/safety/queue-rows';
import { capacityValid } from '../src/features/admin/groups/capacity';

const reply = (body: unknown, ok = true) =>
  vi.fn().mockResolvedValue({ ok, json: () => Promise.resolve(body) }) as unknown as typeof fetch;

const live = {
  entries: [
    {
      id: 'line',
      name: { en: 'Line', bn: 'লাইন' },
      number: '16000',
      kind: 'crisis',
      hours: 'Always',
      note: { en: 'Talk', bn: 'কথা' },
    },
  ],
  verifiedOn: '2026-12-01',
};

test('the crisis list falls back to the package list on any failure', async () => {
  const fallback = packageEntries();
  const failing = vi.fn().mockRejectedValue(new Error('down')) as unknown as typeof fetch;
  expect(await loadCrisisEntries(failing)).toEqual(fallback);
  expect(await loadCrisisEntries(reply({}, false))).toEqual(fallback);
  expect(await loadCrisisEntries(reply({ entries: [{ id: 'x' }] }))).toEqual(fallback);
  expect(
    await loadCrisisEntries(reply({ entries: [{ ...live.entries[0], number: 'abc' }] })),
  ).toEqual(fallback);
  expect(
    await loadCrisisEntries(reply({ entries: [{ ...live.entries[0], kind: 'health' }] })),
  ).toEqual(fallback);
});

test('a signed list from the API is used, sorted by kind', async () => {
  const health = { ...live.entries[0], id: 'h', kind: 'health' };
  const loaded = await loadCrisisEntries(reply({ entries: [health, live.entries[0]] }));
  expect(loaded.map((e) => e.id)).toEqual(['line', 'h']);
  expect(parseCrisis(null)).toBeNull();
});

test('only the shipped package entries count as English-only fallbacks', () => {
  expect(packageEntries().map(fallbackId)).toEqual(
    expect.arrayContaining(['emergency-999', 'kaan-pete-roi', 'shastho-batayon']),
  );
  expect(fallbackId({ ...packageEntries()[0]!, name: { en: 'Edited', bn: 'সম্পাদিত' } })).toBeNull();
});

const filled = (patch: Partial<EntryDraft> = {}): EntryDraft => ({
  ...blankEntry(),
  nameEn: 'Line',
  nameBn: 'লাইন',
  number: '09612-119911',
  ...patch,
});

test('a crisis entry cannot be saved without both names', () => {
  expect(entryIssues(filled())).toEqual([]);
  expect(entryIssues(filled({ nameBn: ' ' }))).toEqual(['nameBn']);
  expect(entryIssues(filled({ nameEn: '' }))).toEqual(['nameEn']);
  expect(entryIssues(filled({ number: 'call me' }))).toEqual(['number']);
  expect(entryIssues(filled({ noteEn: 'Hi' }))).toEqual(['noteBn']);
});

test('a draft needs an emergency or crisis line and builds unique ids', () => {
  expect(listIssue([])).toBe('empty');
  expect(listIssue([filled({ kind: 'health' })])).toBe('needsCrisisLine');
  expect(listIssue([filled()])).toBeNull();
  const body = toBody([filled(), filled(), filled({ id: 'kept', hours: ' Daily ' })]);
  expect(body.map((e) => e.id)).toEqual(['line', 'line-2', 'kept']);
  expect(body[2]).toMatchObject({ hours: 'Daily' });
  expect(body[0]).not.toHaveProperty('note');
});

test('the queue view keeps only status words, never message text', () => {
  const rows = queueRows({
    unassigned: 1,
    open: [
      {
        id: 't1',
        ageBand: 'hours',
        assigned: false,
        reason: 'companion',
        levelWord: 'urgent',
        message: 'private words',
      },
    ],
  } as never);
  expect(rows).toEqual([
    { id: 't1', ageBand: 'hours', assigned: false, reason: 'companion', levelWord: 'urgent' },
  ]);
  expect(JSON.stringify(rows)).not.toContain('private');
});

test('capacity stays within 3 to 12', () => {
  expect(['3', '12'].every(capacityValid)).toBe(true);
  expect(['2', '13', '', '4.5'].some(capacityValid)).toBe(false);
});
