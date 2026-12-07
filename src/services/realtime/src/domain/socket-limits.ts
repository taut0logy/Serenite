export function createFrameLimiter(frames: number, windowMs: number) {
  let seen: number[] = [];
  return {
    allow(now: number): boolean {
      seen = seen.filter((t) => now - t < windowMs);
      if (seen.length >= frames) return false;
      seen.push(now);
      return true;
    },
  };
}

export const overCap = (count: number, cap: number): boolean => count >= cap;
