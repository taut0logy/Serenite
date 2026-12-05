import { distance, type Vector } from './vector.js';

export function blend(
  seed: Vector,
  centroid: Vector | null,
  members: number,
  fullWeightAt = 5,
): number[] {
  if (!centroid) return [...seed];
  const w = Math.min(1, members / fullWeightAt);
  return seed.map((s, i) => s * (1 - w) + centroid[i]! * w);
}

export const matchScore = (user: Vector, target: Vector, scale = 2): number =>
  Math.round(Math.max(0, Math.min(100, 100 * Math.exp(-distance(user, target) / scale))));

export function explain(user: Vector, target: Vector, dims: readonly string[], top = 2): string[] {
  const rows = dims.map((dim, i) => ({
    dim,
    elevation: Math.min(user[i]!, target[i]!),
    closeness: -Math.abs(user[i]! - target[i]!),
  }));
  const shared = rows.filter((r) => r.elevation > 0);
  const pool = shared.length
    ? shared.sort((a, b) => b.elevation - a.elevation)
    : rows.sort((a, b) => b.closeness - a.closeness);
  return pool.slice(0, top).map((r) => r.dim);
}
