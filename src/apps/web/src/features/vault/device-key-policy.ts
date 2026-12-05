export const deviceKeyIsCurrent = (stored: number | undefined, server: number): boolean =>
  stored === server;
