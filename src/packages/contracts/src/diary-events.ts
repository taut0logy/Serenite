import { z } from 'zod';
import { defineEvent } from './events.js';

export const DiaryEntrySaved = defineEvent({
  service: 'diary',
  aggregate: 'entry',
  name: 'saved',
  version: 1,
  data: z.strictObject({ userId: z.string().min(1), day: z.iso.date() }),
});
