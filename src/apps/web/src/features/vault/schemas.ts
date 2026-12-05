import { z } from 'zod';
import { MAX_PASSWORD, MIN_PASSWORD } from '../auth/password-strength';
import type { Translate } from '../auth/schemas';

export const passphraseSchema = (m: Translate) =>
  z
    .object({
      passphrase: z
        .string()
        .min(MIN_PASSWORD, m('password_short'))
        .max(MAX_PASSWORD, m('password_long')),
      repeat: z.string(),
      remember: z.boolean(),
    })
    .refine((v) => v.passphrase === v.repeat, {
      path: ['repeat'],
      message: m('passphrase_mismatch'),
    });

export const unlockSchema = (m: Translate, mode: 'passphrase' | 'recovery') =>
  z.object({
    secret:
      mode === 'passphrase'
        ? z.string().min(1, m('password_required'))
        : z.string().trim().min(1, m('recovery_required')),
    remember: z.boolean(),
  });

export const phraseSavedSchema = (m: Translate) =>
  z.object({ saved: z.boolean().refine(Boolean, m('confirm_required')) });
