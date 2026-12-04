const MAX_LENGTH = 2048;
const UNSAFE = /^\/\/|[\\\p{Cc}]/u;
const ASCII_ESCAPE = /%([0-7][0-9a-f])/gi;

function asciiDecoded(value: string): string {
  for (let prev = ''; prev !== value;) {
    prev = value;
    value = value.replace(ASCII_ESCAPE, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
  }
  return value;
}

export function safeRedirect(target: string | null, fallback = '/'): string {
  const ok =
    typeof target === 'string' &&
    target.length <= MAX_LENGTH &&
    target.startsWith('/') &&
    !UNSAFE.test(asciiDecoded(target));
  return ok ? target : fallback;
}
