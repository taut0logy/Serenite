export function checkPublicOrigin(origin: string, devOrigin?: string): string {
  if (origin !== devOrigin && !origin.startsWith('https://')) {
    throw new Error('PUBLIC_ORIGIN must be https unless it equals DEV_ORIGIN');
  }
  return origin;
}
