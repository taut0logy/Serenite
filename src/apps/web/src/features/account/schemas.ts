import { z } from 'zod';
import { MAX_PASSWORD, MIN_PASSWORD } from '../auth/password-strength';
import type { Translate } from '../auth/schemas';

const MIN_AGE = 13;
const EARLIEST = '1900-01-01';

export const latestBirth = (now = new Date()) => {
  const latest = new Date(now);
  latest.setUTCFullYear(now.getUTCFullYear() - MIN_AGE);
  return latest.toISOString().slice(0, 10);
};

export const profileSchema = (m: Translate, now = new Date()) =>
  z.object({
    name: z.string().trim().min(1, m('name_required')).max(100, m('name_long')),
    dateOfBirth: z
      .string()
      .refine((v) => v === '' || (/^\d{4}-\d{2}-\d{2}$/.test(v) && v >= EARLIEST), m('dob_invalid'))
      .refine((v) => v === '' || v <= latestBirth(now), m('dob_young')),
  });

export const changeEmailSchema = (m: Translate, current: string) =>
  z.object({
    email: z
      .string()
      .trim()
      .pipe(z.email(m('email_invalid')))
      .refine((v) => v.toLowerCase() !== current.toLowerCase(), m('email_same')),
  });

export const changePasswordSchema = (m: Translate) =>
  z.object({
    current: z.string().min(1, m('password_required')),
    next: z.string().min(MIN_PASSWORD, m('password_short')).max(MAX_PASSWORD, m('password_long')),
  });

export const passwordConfirmSchema = (m: Translate, needsPassword = true) =>
  z.object({ password: needsPassword ? z.string().min(1, m('password_required')) : z.string() });

export const totpCodeSchema = (m: Translate) =>
  z.object({
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, m('code_invalid')),
  });

export const deleteSchema = (m: Translate, needsPassword: boolean) =>
  z.object({
    password: needsPassword ? z.string().min(1, m('password_required')) : z.string(),
    confirm: z.boolean().refine(Boolean, m('confirm_required')),
  });

export type ProfileValues = z.infer<ReturnType<typeof profileSchema>>;
