import type { Ineligibility } from '@serenite/matching';

export type Refusal = Ineligibility | 'leads_group';

export const moveRefusal = (refusal: Refusal | null, waitlist: boolean): Refusal | null =>
  refusal === 'full' && waitlist ? null : refusal;
