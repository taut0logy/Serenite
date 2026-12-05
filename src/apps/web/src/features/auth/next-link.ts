import { safeNext } from '../../lib/safe-next';

// Re-validates a requested next and carries it as a query parameter.
export function withNext(path: string, requested: string | null): string {
  if (requested === null) return path;
  return `${path}${path.includes('?') ? '&' : '?'}${new URLSearchParams({ next: safeNext(requested) })}`;
}
