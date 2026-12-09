import { EXPRESSIONS, type Expression } from './live-client';

export interface FaceArt {
  src: string;
  eyes: [number, number, number];
  mouth: [number, number];
}

export type FaceMap = Partial<Record<Expression, FaceArt>>;

const nums = (v: unknown, n: number): v is number[] =>
  Array.isArray(v) && v.length === n && v.every((x) => typeof x === 'number');

export function parseManifest(raw: unknown): FaceMap {
  const faces = (raw as { faces?: Record<string, Partial<FaceArt>> } | null)?.faces ?? {};
  const out: FaceMap = {};
  for (const id of EXPRESSIONS) {
    const f = faces[id];
    if (
      f &&
      typeof f.src === 'string' &&
      f.src.startsWith('/companion/faces/') &&
      nums(f.eyes, 3) &&
      nums(f.mouth, 2)
    )
      out[id] = f as FaceArt;
  }
  return out;
}

let cached: Promise<FaceMap> | undefined;

export const loadFaces = () =>
  (cached ??= fetch('/companion/manifest.json')
    .then((r) => (r.ok ? r.json() : null))
    .then(parseManifest)
    .catch(() => ({})));
