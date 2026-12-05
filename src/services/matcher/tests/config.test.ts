import { expect, test } from 'vitest';
import { parseConfig } from '../src/config.js';

test('config: defaults from spec 14; negative margin rejected', () => {
  expect(parseConfig({})).toEqual({
    rematchThetaShift: 0.75,
    rematchMargin: 10,
    rematchCooldownDays: 30,
    groupViabilityFloor: 3,
    facilitatorGraceDays: 14,
    riskHoldDays: 7,
  });
  expect(parseConfig({ RISK_HOLD_DAYS: '3' }).riskHoldDays).toBe(3);
  expect(() => parseConfig({ REMATCH_MARGIN: '-1' })).toThrow();
  expect(() => parseConfig({ REMATCH_MARGIN: '' })).toThrow();
});
