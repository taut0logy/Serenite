import { z } from 'zod';
import { defineEvent } from './events.js';

export const SessionRevoked = defineEvent({
  service: 'auth',
  aggregate: 'session',
  name: 'revoked',
  version: 1,
  data: z.object({ sessionId: z.string().min(1), expiresAt: z.iso.datetime() }),
});

const userEvent = <T>(name: string, data: z.ZodType<T>) =>
  defineEvent({ service: 'auth', aggregate: 'user', name, version: 1, data });

export const UserRegistered = userEvent(
  'registered',
  z.object({ userId: z.string().min(1), name: z.string(), email: z.email() }),
);

// Redacted twin of registered: ids and time only, no name or email.
export const UserCreated = userEvent(
  'created',
  z.strictObject({ userId: z.string().min(1), createdAt: z.iso.datetime() }),
);

export const UserUpdated = userEvent(
  'updated',
  z.object({
    userId: z.string().min(1),
    name: z.string(),
    image: z.string().nullable(),
    email: z.email().optional(),
  }),
);

export const UserRolesChanged = userEvent(
  'roles.changed',
  z.object({ userId: z.string().min(1), roles: z.array(z.string().min(1)) }),
);

export const UserDeleted = userEvent('deleted', z.object({ userId: z.string().min(1) }));

export const UserSuspended = userEvent('suspended', z.strictObject({ userId: z.string().min(1) }));

export const UserRestored = userEvent('restored', z.strictObject({ userId: z.string().min(1) }));

export const EmailRequested = defineEvent({
  service: 'auth',
  aggregate: 'email',
  name: 'requested',
  version: 1,
  data: z.discriminatedUnion('template', [
    z.object({
      template: z.literal('verify-email'),
      to: z.email(),
      name: z.string(),
      url: z.url(),
    }),
    z.object({
      template: z.literal('reset-password'),
      to: z.email(),
      name: z.string(),
      url: z.url(),
    }),
    z.object({
      template: z.literal('account-exists'),
      to: z.email(),
      name: z.string(),
      signInUrl: z.url(),
      resetUrl: z.url(),
    }),
    z.object({
      template: z.literal('change-email-verify'),
      to: z.email(),
      name: z.string(),
      url: z.url(),
    }),
    z.object({
      template: z.literal('email-changed-notice'),
      to: z.email(),
      name: z.string(),
      newEmail: z.email(),
    }),
    z.object({ template: z.literal('two-factor-reset'), to: z.email(), name: z.string() }),
    z.object({ template: z.literal('account-suspended'), to: z.email(), name: z.string() }),
  ]),
});
