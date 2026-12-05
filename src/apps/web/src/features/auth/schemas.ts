import { z } from 'zod';
import type en from '../../i18n/messages/en.json';
import { MAX_PASSWORD, MIN_PASSWORD } from './password-strength';

export type ValidationKey = keyof (typeof en)['auth']['validation'];
export type Translate = (key: ValidationKey) => string;

const email = (m: Translate) =>
  z
    .string()
    .trim()
    .pipe(z.email(m('email_invalid')));
const newPassword = (m: Translate) =>
  z.string().min(MIN_PASSWORD, m('password_short')).max(MAX_PASSWORD, m('password_long'));

export const signUpSchema = (m: Translate) =>
  z.object({
    name: z.string().trim().min(1, m('name_required')).max(100, m('name_long')),
    email: email(m),
    password: newPassword(m),
    website: z.string(),
    altcha: z.string().min(1, m('altcha_required')),
  });

export const signInSchema = (m: Translate) =>
  z.object({ email: email(m), password: z.string().min(1, m('password_required')) });

export const forgotPasswordSchema = (m: Translate) => z.object({ email: email(m) });

export const resetPasswordSchema = (m: Translate) => z.object({ password: newPassword(m) });

export const twoFactorSchema = (m: Translate, method: 'totp' | 'backup') =>
  z.object({
    code:
      method === 'totp'
        ? z
            .string()
            .trim()
            .regex(/^\d{6}$/, m('code_invalid'))
        : z.string().trim().min(1, m('code_required')),
    trustDevice: z.boolean(),
  });

export type SignUpValues = z.infer<ReturnType<typeof signUpSchema>>;
export type SignInValues = z.infer<ReturnType<typeof signInSchema>>;
export type ForgotPasswordValues = z.infer<ReturnType<typeof forgotPasswordSchema>>;
export type ResetPasswordValues = z.infer<ReturnType<typeof resetPasswordSchema>>;
export type TwoFactorValues = z.infer<ReturnType<typeof twoFactorSchema>>;
