import { expect, test } from 'vitest';
import { mapData, type MapEntry } from '../src/features/diary/map-data';

const range = { from: '2026-12-01', to: '2026-12-31' };
const entry = (over: Partial<MapEntry>): MapEntry => ({
  day: '2026-12-08',
  userMood: null,
  aiMood: null,
  themes: [],
  ...over,
});

test('the person pick sits beside the guessed mood and wins on the line', () => {
  const [point] = mapData([entry({ userMood: 'low', aiMood: 'okay' })], range, 'day');
  expect(point).toMatchObject({ userMood: 'low', aiMood: 'okay', disagree: false });
});

test('two steps apart disagree, one step does not', () => {
  const far = mapData([entry({ userMood: 'very_low', aiMood: 'okay' })], range, 'day');
  const near = mapData([entry({ userMood: 'low', aiMood: 'okay' })], range, 'day');
  expect(far[0]?.disagree).toBe(true);
  expect(near[0]?.disagree).toBe(false);
});

test('the latest entry of the day with a mood wins, themes merge', () => {
  const [point] = mapData(
    [
      entry({ userMood: 'good', aiMood: 'good', themes: ['sleep'] }),
      entry({ userMood: 'low', aiMood: null, themes: ['work'] }),
      entry({ userMood: null, aiMood: 'okay' }),
    ],
    range,
    'day',
  );
  expect(point).toMatchObject({ userMood: 'low', aiMood: 'okay', themes: ['sleep', 'work'] });
});

test('days outside the range are left out', () => {
  expect(mapData([entry({ day: '2026-11-30', userMood: 'good' })], range, 'day')).toEqual([]);
});

test('week points group by Monday and prefer the rollup mood', () => {
  const entries = [
    entry({ day: '2026-12-07', aiMood: 'low' }),
    entry({ day: '2026-12-09', aiMood: 'low', themes: ['work'] }),
  ];
  const rollups = [
    { kind: 'week' as const, start: '2026-12-07', mood: 'good' as const, themes: ['rest'] },
  ];
  expect(mapData(entries, range, 'week', rollups)).toEqual([
    { start: '2026-12-07', userMood: undefined, aiMood: 'good', disagree: false, themes: ['rest'] },
  ]);
  expect(mapData(entries, range, 'week')[0]).toMatchObject({ aiMood: 'low', themes: ['work'] });
});
