import { BANDS, DOMAINS, type Domain } from '@serenite/assessment-banks';
import { z } from 'zod';
import type en from '../../i18n/messages/en.json';
import { isTimeZone } from './zoned-time';

export type ValidationKey = keyof (typeof en)['groupAdmin']['validation'];
export type Translate = (key: ValidationKey) => string;

export const CAPACITY = { min: 3, max: 12 } as const;
export const SEED_RANGE = { min: -4, max: 4 } as const;
export const DURATION = { min: 30, max: 180 } as const;

const whole = (m: Translate, min: number, max: number, rangeKey: ValidationKey, int = true) => {
  const range = z
    .number({ error: m('number') })
    .min(min, m(rangeKey))
    .max(max, m(rangeKey));
  return z
    .string()
    .trim()
    .min(1, m('required'))
    .transform(Number)
    .pipe(int ? range.int(m(rangeKey)) : range);
};

export const groupFormSchema = (m: Translate) =>
  z
    .object({
      name: z.string().trim().min(1, m('nameRequired')).max(80, m('nameLong')),
      description: z.string().trim().max(500, m('descriptionLong')),
      tags: z
        .string()
        .transform((s) =>
          s
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
        )
        .pipe(z.array(z.string().max(24, m('tagLong'))).max(5, m('tagsMany'))),
      minBand: z.enum(BANDS),
      maxBand: z.enum(BANDS),
      capacity: whole(m, CAPACITY.min, CAPACITY.max, 'capacityRange'),
      seed: z
        .object(
          Object.fromEntries(
            DOMAINS.map((d) => [d, whole(m, SEED_RANGE.min, SEED_RANGE.max, 'seedRange', false)]),
          ) as Record<Domain, ReturnType<typeof whole>>,
        )
        .optional(),
    })
    .refine((v) => BANDS.indexOf(v.maxBand) >= BANDS.indexOf(v.minBand), {
      message: m('bandOrder'),
      path: ['maxBand'],
    });

export const scheduleFormSchema = (m: Translate) =>
  z
    .object({
      cadence: z.enum(['weekly', 'biweekly', 'monthly']),
      weekday: z.string(),
      dayOfMonth: z.string(),
      time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, m('timeInvalid')),
      durationMinutes: whole(m, DURATION.min, DURATION.max, 'durationRange'),
      timezone: z
        .string()
        .trim()
        .max(64, m('timezoneInvalid'))
        .refine(isTimeZone, m('timezoneInvalid')),
      anchorDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, m('dateInvalid')),
    })
    .superRefine((v, ctx) => {
      const monthly = v.cadence === 'monthly';
      const field = monthly ? 'dayOfMonth' : 'weekday';
      const [min, max] = monthly ? [1, 31] : [0, 6];
      const n = Number(v[field]);
      if (v[field] === '' || !Number.isInteger(n) || n < min || n > max)
        ctx.addIssue({ code: 'custom', path: [field], message: m(`${field}Required`) });
    })
    .transform(({ cadence, weekday, dayOfMonth, ...rest }) => ({
      cadence,
      ...(cadence === 'monthly'
        ? { dayOfMonth: Number(dayOfMonth) }
        : { weekday: Number(weekday) }),
      ...rest,
    }));

export type GroupFormInput = z.input<ReturnType<typeof groupFormSchema>>;
export type GroupFormOutput = z.output<ReturnType<typeof groupFormSchema>>;
export type ScheduleFormInput = z.input<ReturnType<typeof scheduleFormSchema>>;
export type ScheduleFormOutput = z.output<ReturnType<typeof scheduleFormSchema>>;
