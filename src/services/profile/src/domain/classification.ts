export function parseClassification(raw: string, optionCount: number): number | null {
  const match = /-?\d+/.exec(raw);
  if (!match) return null;
  const index = Number(match[0]);
  return index >= 0 && index < optionCount ? index : null;
}
