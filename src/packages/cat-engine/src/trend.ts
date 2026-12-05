export function changeVerdict(
  previous: number | null,
  current: number | null,
  band = 0.3,
): 'improved' | 'worsened' | 'stable' {
  if (previous === null || current === null) return 'stable';
  const delta = current - previous;
  if (delta <= -band) return 'improved';
  return delta >= band ? 'worsened' : 'stable';
}
