import { BANDS } from './outcome.js';

export const GROUP_POLICY = {
  levels: BANDS,
  leadRequiredFrom: 'MODERATE',
  maxGroups: 3,
} as const;
