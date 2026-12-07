import { safeNext } from '../../lib/safe-next';

export function withNext(path: string, requested: string | null): string {
  if (requested === null) return path;
  return `${path}${path.includes('?') ? '&' : '?'}${new URLSearchParams({ next: safeNext(requested) })}`;
}
