const hostAllowed = (host: string, allow: string[]): boolean =>
  allow.some((a) => (a.startsWith('*.') ? host.endsWith(a.slice(1)) : host === a));

export const parseAllowHosts = (list: string): string[] =>
  list
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter((h) => h.length > 2);

export function parsePushEndpoint(raw: string, allow: string[], allowHttp = false): URL | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const scheme = url.protocol === 'https:' || (allowHttp && url.protocol === 'http:');
  const plainPort = allowHttp || url.port === '';
  const ok =
    scheme && plainPort && !url.username && !url.password && hostAllowed(url.hostname, allow);
  return ok ? url : null;
}
