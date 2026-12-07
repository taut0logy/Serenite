import {
  EmailRequested,
  SessionRevoked,
  UserCreated,
  UserDeleted,
  UserRegistered,
  UserRolesChanged,
  UserUpdated,
  type EventDef,
} from '@serenite/contracts';
import type { Clock, EventPublisher } from './ports.js';

type EmailRequest = typeof EmailRequested extends EventDef<infer T> ? T : never;

// Token lifetime plus the verifier's 30 s clock tolerance, so a revoked token cannot revive.
export const DENYLIST_TTL_MS = (10 * 60 + 30) * 1000;

export const userRegistered = (
  events: EventPublisher,
  user: { id: string; name: string; email: string },
  clock: Clock,
): Promise<void> =>
  events.publish(UserRegistered, {
    subject: user.id,
    data: { userId: user.id, name: user.name, email: user.email },
    aggregateVersion: clock().getTime(),
  });

export const userCreated = (
  events: EventPublisher,
  user: { id: string; createdAt: Date },
): Promise<void> =>
  events.publish(UserCreated, {
    subject: user.id,
    data: { userId: user.id, createdAt: user.createdAt.toISOString() },
    aggregateVersion: user.createdAt.getTime(),
  });

export const userUpdated = (
  events: EventPublisher,
  user: { id: string; name: string; image?: string | null | undefined; updatedAt: Date },
): Promise<void> =>
  events.publish(UserUpdated, {
    subject: user.id,
    data: { userId: user.id, name: user.name, image: user.image ?? null },
    aggregateVersion: user.updatedAt.getTime(),
  });

export const rolesChanged = (
  events: EventPublisher,
  userId: string,
  roles: string[],
  updatedAt: Date,
): Promise<void> =>
  events.publish(UserRolesChanged, {
    subject: userId,
    data: { userId, roles },
    aggregateVersion: updatedAt.getTime(),
  });

export const userDeleted = (events: EventPublisher, clock: Clock, userId: string): Promise<void> =>
  events.publish(UserDeleted, {
    subject: userId,
    data: { userId },
    aggregateVersion: clock().getTime() + 1,
  });

export const emailRequested = (
  events: EventPublisher,
  userId: string,
  email: EmailRequest,
): Promise<void> => events.publish(EmailRequested, { subject: userId, data: email });

export const sessionRevoked = (
  events: EventPublisher,
  clock: Clock,
  sessionId: string,
): Promise<void> =>
  events.publish(SessionRevoked, {
    subject: sessionId,
    data: {
      sessionId,
      expiresAt: new Date(clock().getTime() + DENYLIST_TTL_MS).toISOString(),
    },
  });
