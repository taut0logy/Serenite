export const TOKEN_OPENS_BEFORE_MS = 10 * 60_000;
export const TOKEN_LOG_KEPT_MS = 30 * 24 * 60 * 60_000;

export type TokenRefusal = 'occurrence.cancelled' | 'occurrence.not_open' | 'occurrence.ended';
export type SessionState = 'upcoming' | 'live' | 'ended';

export function tokenRefusal(
  o: { status: 'scheduled' | 'cancelled'; startsAt: Date; endsAt: Date; endedAt: Date | null },
  now: Date,
): TokenRefusal | null {
  if (o.status === 'cancelled') return 'occurrence.cancelled';
  if (o.endedAt) return 'occurrence.ended';
  if (now.getTime() < o.startsAt.getTime() - TOKEN_OPENS_BEFORE_MS) return 'occurrence.not_open';
  return now >= o.endsAt ? 'occurrence.ended' : null;
}

export function sessionState(
  o: { endsAt: Date; liveAt: Date | null; endedAt: Date | null },
  now: Date,
): SessionState {
  if (o.endedAt || o.endsAt <= now) return 'ended';
  return o.liveAt ? 'live' : 'upcoming';
}
