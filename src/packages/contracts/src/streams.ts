import { SERVICE_NAMES } from './permissions.js';

export interface StreamSpec {
  name: string;
  subjects: string[];
  maxAgeHours: number;
}

export const STREAMS: ReadonlyArray<StreamSpec> = [
  { name: 'AUTH', subjects: ['auth.user.>', 'auth.session.>'], maxAgeHours: 720 },
  { name: 'AUTH_EMAIL', subjects: ['auth.email.>'], maxAgeHours: 24 },
  ...SERVICE_NAMES.filter((s) => s !== 'auth').map((s) => ({
    name: s.toUpperCase(),
    subjects: [`${s}.>`],
    maxAgeHours: 720,
  })),
];
