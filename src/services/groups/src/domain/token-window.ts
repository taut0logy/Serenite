export const TOKEN_OPENS_BEFORE_MS = 10 * 60_000;

export type TokenRefusal = 'occurrence.cancelled' | 'occurrence.not_open' | 'occurrence.ended';

export function tokenRefusal(
  o: { status: 'scheduled' | 'cancelled'; startsAt: Date; endsAt: Date },
  now: Date,
): TokenRefusal | null {
  if (o.status === 'cancelled') return 'occurrence.cancelled';
  if (now.getTime() < o.startsAt.getTime() - TOKEN_OPENS_BEFORE_MS) return 'occurrence.not_open';
  return now >= o.endsAt ? 'occurrence.ended' : null;
}
