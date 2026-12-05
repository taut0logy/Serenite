import type { Domain } from '../domains.js';
import { buildBank, type BankItem } from '../parameter-set.js';
import { anxietyRows } from './anxiety.js';
import { depressionRows } from './depression.js';
import { selfWorthRows } from './self-worth.js';
import { sleepRows } from './sleep.js';
import { socialRows } from './social.js';
import { traumaRows } from './trauma.js';

export { TRAUMA_EXPOSURE_GATE } from './trauma.js';

export const BANKS: Record<Domain, readonly BankItem[]> = {
  depression: buildBank('depression', depressionRows),
  anxiety: buildBank('anxiety', anxietyRows),
  trauma: buildBank('trauma', traumaRows),
  sleep: buildBank('sleep', sleepRows),
  social: buildBank('social', socialRows),
  selfWorth: buildBank('selfWorth', selfWorthRows),
};
