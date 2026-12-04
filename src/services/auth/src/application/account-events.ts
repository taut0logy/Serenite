import {
  EmailRequested,
  SessionRevoked,
  UserDeleted,
  UserRegistered,
  type EventDef,
} from '@serenite/contracts';
import type { Clock, EventPublisher } from './ports.js';

type EmailRequest = typeof EmailRequested extends EventDef<infer T> ? T : never;

const ACCESS_TOKEN_TTL_MS = 10 * 60 * 1000;

export const userRegistered = (
  events: EventPublisher,
  user: { id: string; name: string; email: string },
): Promise<void> =>
  events.publish(UserRegistered, {
    subject: user.id,
    data: { userId: user.id, name: user.name, email: user.email },
  });

export const userDeleted = (events: EventPublisher, userId: string): Promise<void> =>
  events.publish(UserDeleted, { subject: userId, data: { userId } });

export const emailRequested = (
  events: EventPublisher,
  userId: string,
  email: EmailRequest,
): Promise<void> => events.publish(EmailRequested, { subject: userId, data: email });

// Services keep the id denylisted only while tokens issued for it can still be valid.
export const sessionRevoked = (
  events: EventPublisher,
  clock: Clock,
  sessionId: string,
): Promise<void> =>
  events.publish(SessionRevoked, {
    subject: sessionId,
    data: {
      sessionId,
      expiresAt: new Date(clock().getTime() + ACCESS_TOKEN_TTL_MS).toISOString(),
    },
  });
