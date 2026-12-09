import { VOICES, type Voice } from './voices';
import { EXPRESSIONS, type Expression } from './live-client';

export interface FaceArt {
  src: string;
  eyes: [number, number, number];
  mouth: [number, number];
}

export interface Overlay {
  mouth: string;
  lid: number;
  tilt: number;
  wash: string | null;
}

export interface Manifest {
  faces: Partial<Record<Voice, FaceArt>>;
  expressions: Partial<Record<Expression, Overlay>>;
}

const nums = (v: unknown, n: number): v is number[] =>
  Array.isArray(v) && v.length === n && v.every((x) => typeof x === 'number');

const isFace = (f: Partial<FaceArt> | undefined): f is FaceArt =>
  !!f &&
  typeof f.src === 'string' &&
  f.src.startsWith('/companion/faces/') &&
  nums(f.eyes, 3) &&
  nums(f.mouth, 2);

const isOverlay = (o: Partial<Overlay> | undefined): o is Overlay =>
  !!o &&
  typeof o.mouth === 'string' &&
  /^[MLHQ0-9 .-]+$/.test(o.mouth) &&
  typeof o.lid === 'number' &&
  typeof o.tilt === 'number' &&
  (o.wash === null || (typeof o.wash === 'string' && /^rgba\([\d., ]+\)$/.test(o.wash)));

export function parseManifest(raw: unknown): Manifest {
  const m = (raw ?? {}) as {
    faces?: Record<string, Partial<FaceArt>>;
    expressions?: Record<string, Partial<Overlay>>;
  };
  const out: Manifest = { faces: {}, expressions: {} };
  for (const id of VOICES) {
    const face = m.faces?.[id];
    if (isFace(face)) out.faces[id] = face;
  }
  for (const id of EXPRESSIONS) {
    const overlay = m.expressions?.[id];
    if (isOverlay(overlay)) out.expressions[id] = overlay;
  }
  return out;
}

let cached: Promise<Manifest> | undefined;

export const loadManifest = () =>
  (cached ??= fetch('/companion/manifest.json')
    .then((r) => (r.ok ? r.json() : null))
    .then(parseManifest)
    .catch(() => parseManifest(null)));
