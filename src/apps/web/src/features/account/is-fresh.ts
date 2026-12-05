const FRESH_MS = 5 * 60 * 1000;

export const isFresh = (createdAt: Date | string) =>
  Date.now() - new Date(createdAt).getTime() < FRESH_MS;
