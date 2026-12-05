import { describe, expect, it } from 'vitest';
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  twoFactorSchema,
} from '../src/features/auth/schemas';

const m = (key: string) => key;
const messages = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.error?.issues.map((i) => i.message) ?? [];
const valid = {
  name: 'Ayesha',
  email: 'a@example.com',
  password: 'correct horse battery',
  website: '',
  altcha: 'payload',
};

describe('signUpSchema', () => {
  const schema = signUpSchema(m);

  it('accepts a complete form and trims name and email', () => {
    const result = schema.safeParse({ ...valid, name: '  Ayesha ', email: ' a@example.com ' });
    expect(result.success && result.data).toMatchObject({ name: 'Ayesha', email: 'a@example.com' });
  });

  it('enforces the 12 to 128 character password rule', () => {
    expect(messages(schema.safeParse({ ...valid, password: 'x'.repeat(11) }))).toEqual([
      'password_short',
    ]);
    expect(schema.safeParse({ ...valid, password: 'x'.repeat(12) }).success).toBe(true);
    expect(messages(schema.safeParse({ ...valid, password: 'x'.repeat(129) }))).toEqual([
      'password_long',
    ]);
  });

  it('requires a name, a valid email and a solved challenge', () => {
    expect(messages(schema.safeParse({ ...valid, name: ' ', email: 'nope', altcha: '' }))).toEqual([
      'name_required',
      'email_invalid',
      'altcha_required',
    ]);
  });
});

describe('other schemas', () => {
  it('does not apply the length rule when signing in', () => {
    expect(signInSchema(m).safeParse({ email: 'a@example.com', password: 'x' }).success).toBe(true);
    expect(messages(signInSchema(m).safeParse({ email: 'a@example.com', password: '' }))).toEqual([
      'password_required',
    ]);
  });

  it('validates the forgot and reset forms', () => {
    expect(forgotPasswordSchema(m).safeParse({ email: 'bad' }).success).toBe(false);
    expect(resetPasswordSchema(m).safeParse({ password: 'short' }).success).toBe(false);
    expect(resetPasswordSchema(m).safeParse({ password: 'long enough pass' }).success).toBe(true);
  });

  it('accepts only six digits for an authenticator code but any backup code', () => {
    const totp = twoFactorSchema(m, 'totp');
    expect(totp.safeParse({ code: ' 123456 ', trustDevice: false }).success).toBe(true);
    expect(messages(totp.safeParse({ code: '12345a', trustDevice: false }))).toEqual([
      'code_invalid',
    ]);
    expect(
      twoFactorSchema(m, 'backup').safeParse({ code: 'ab12-cd34', trustDevice: true }).success,
    ).toBe(true);
    expect(
      messages(twoFactorSchema(m, 'backup').safeParse({ code: ' ', trustDevice: true })),
    ).toEqual(['code_required']);
  });
});
