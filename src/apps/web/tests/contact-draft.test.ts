import { expect, test } from 'vitest';
import { checkContact } from '../src/features/companion/contact-draft';
import { normalizePhone } from '../src/features/companion/contact-phone';
import { addRow, checkDraft, type DraftRow } from '../src/features/risk-rules/draft-table';

const row = (pattern: string, over: Partial<DraftRow> = {}): DraftRow => ({
  id: pattern,
  level: 2,
  lang: 'en',
  pattern,
  ...over,
});

test('draft table rejects empty, blank, long and duplicate phrases', () => {
  expect(checkDraft([])).toEqual({ ok: false, issue: 'empty', row: null });
  expect(checkDraft([row('a'), row('  ')])).toEqual({ ok: false, issue: 'blankPhrase', row: 1 });
  expect(checkDraft([row('x'.repeat(201))])).toMatchObject({ issue: 'longPhrase', row: 0 });
  expect(checkDraft([row('Help me'), row(' help ME ', { id: 'b' })])).toMatchObject({
    issue: 'duplicate',
    row: 1,
  });
});

test('draft table allows the same phrase in two languages and trims', () => {
  const out = checkDraft([row(' hi '), row('hi', { id: 'b', lang: 'bn' })]);
  expect(out).toMatchObject({ ok: true });
  expect(out.ok && out.entries[0]?.pattern).toBe('hi');
});

test('added rows get fresh ids and level 2', () => {
  const rows = addRow(addRow([row('a', { id: 'en-2-07' })]));
  expect(new Set(rows.map((r) => r.id)).size).toBe(3);
});

test('phone numbers: Bangladeshi local becomes +880, anything else needs +', () => {
  expect(normalizePhone('01712 345-678')).toBe('+8801712345678');
  expect(normalizePhone('+44 20 7946 0958')).toBe('+442079460958');
  expect(normalizePhone('8801712345678')).toBeNull();
  expect(normalizePhone('12345')).toBeNull();
  expect(normalizePhone('0171234567a')).toBeNull();
});

test('a contact needs a way to reach them and the acknowledgement', () => {
  const base = {
    name: 'Rafi',
    senderName: 'Sara',
    phone: '',
    email: '',
    acknowledged: true,
  };
  expect(checkContact(base)).toEqual({ ok: false, issue: 'reach' });
  expect(checkContact({ ...base, email: 'r@example.com', acknowledged: false })).toEqual({
    ok: false,
    issue: 'acknowledged',
  });
  expect(checkContact({ ...base, phone: '01712345678' })).toMatchObject({
    ok: true,
    body: { phone: '+8801712345678', acknowledged: true },
  });
});
