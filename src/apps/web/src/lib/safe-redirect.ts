const UNSAFE = /^\/\/|[\\\p{Cc}]/u;

function fullyDecoded(value: string): string {
  for (let prev = ''; prev !== value;) {
    prev = value;
    try {
      value = decodeURIComponent(value);
    } catch {
      return value;
    }
  }
  return value;
}

export function safeRedirect(target: string | null, fallback = '/'): string {
  return target?.startsWith('/') && !UNSAFE.test(fullyDecoded(target)) ? target : fallback;
}
