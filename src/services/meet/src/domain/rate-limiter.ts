export type Bucket =
  'chat' | 'reaction' | 'hand' | 'produce' | 'moderate' | 'viewport' | 'poll' | 'frame';
export type BucketSpec = { capacity: number; refillMs: number };

export const MEET_BUCKETS: Record<Bucket, BucketSpec> = {
  chat: { capacity: 5, refillMs: 2000 },
  reaction: { capacity: 10, refillMs: 1000 },
  hand: { capacity: 10, refillMs: 1000 },
  produce: { capacity: 10, refillMs: 6000 },
  moderate: { capacity: 30, refillMs: 10_000 / 30 },
  viewport: { capacity: 10, refillMs: 100 },
  poll: { capacity: 10, refillMs: 6000 },
  frame: { capacity: 60, refillMs: 100 },
};

export function createLimiter(buckets: Record<Bucket, BucketSpec>) {
  const state = new Map<Bucket, { tokens: number; at: number }>();
  return {
    allow(bucket: Bucket, now: number): boolean {
      const { capacity, refillMs } = buckets[bucket];
      const s = state.get(bucket) ?? { tokens: capacity, at: now };
      const tokens = Math.min(capacity, s.tokens + Math.max(0, now - s.at) / refillMs);
      const ok = tokens >= 1;
      state.set(bucket, { tokens: ok ? tokens - 1 : tokens, at: now });
      return ok;
    },
  };
}
