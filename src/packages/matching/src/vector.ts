export type Vector = readonly number[];

export const toVector = (
  values: Readonly<Partial<Record<string, number>>>,
  dims: readonly string[],
): number[] => dims.map((d) => values[d] ?? 0);

export const distance = (a: Vector, b: Vector): number =>
  Math.sqrt(a.reduce((s, x, i) => s + (x - b[i]!) ** 2, 0));

export function centroid(vectors: readonly Vector[]): number[] | null {
  const first = vectors[0];
  return first
    ? first.map((_, i) => vectors.reduce((s, v) => s + v[i]!, 0) / vectors.length)
    : null;
}
