const STEPS_MS = [1000, 2000, 4000, 8000];
const STEADY_MS = 30_000;

export const reconnectDelay = (attempt: number) => STEPS_MS[attempt] ?? STEADY_MS;

export const shouldReconnect = (code: number, reason: string) =>
  code !== 4409 && reason !== 'replaced';
