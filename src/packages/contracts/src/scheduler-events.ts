import { z } from 'zod';
import { defineEvent } from './events.js';

const tick = (name: string) =>
  defineEvent({
    service: 'scheduler',
    aggregate: 'tick',
    name,
    version: 1,
    data: z.object({ at: z.iso.datetime() }),
  });

export const OccurrencesTick = tick('occurrences');
export const RematchTick = tick('rematch');
