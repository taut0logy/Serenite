export function normalizePhone(input: string): string | null {
  const raw = input.replace(/[\s\-().]/g, '');
  if (/^01\d{9}$/.test(raw)) return `+88${raw}`;
  return /^\+[1-9]\d{7,14}$/.test(raw) ? raw : null;
}
