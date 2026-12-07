import { BANDS } from './outcome.js';

export const GROUP_POLICY = {
  version: 'v1',
  levels: BANDS,
  leadRequiredFrom: 'MODERATE',
  maxGroups: 3,
} as const;

// Members a group needs before it counts as viable; groups and matcher share it.
export const GROUP_VIABILITY_FLOOR = 3;
