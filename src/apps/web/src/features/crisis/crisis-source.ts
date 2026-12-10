import { CRISIS_RESOURCES, dialable } from '@serenite/crisis';
import { z } from 'zod';

export const FALLBACK_IDS = ['shastho-batayon', 'emergency-999', 'kaan-pete-roi'] as const;
export type FallbackId = (typeof FALLBACK_IDS)[number];

const KIND_ORDER = ['emergency', 'crisis', 'health'] as const;
const pair = z.object({ en: z.string().trim().min(1), bn: z.string().trim().min(1) });
const entry = z.object({
  id: z.string().min(1),
  name: pair,
  number: z.string().refine((n) => /^\+?\d{3,}$/.test(dialable(n))),
  kind: z.enum(KIND_ORDER),
  hours: z.string().min(1).optional(),
  note: pair.optional(),
});
const body = z.object({ entries: z.array(entry).min(1) });

export type CrisisEntry = z.infer<typeof entry>;

const byKind = (a: CrisisEntry, b: CrisisEntry) =>
  KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind);

export const parseCrisis = (value: unknown): CrisisEntry[] | null => {
  const parsed = body.safeParse(value);
  if (!parsed.success || parsed.data.entries.every((e) => e.kind === 'health')) return null;
  return [...parsed.data.entries].sort(byKind);
};

export const packageEntries = (): CrisisEntry[] =>
  CRISIS_RESOURCES.map((r) => ({
    id: r.id,
    name: { en: r.name, bn: r.name },
    number: r.number,
    kind: r.kind,
    hours: r.hours,
    note: { en: r.purpose, bn: r.purpose },
  }));

// Entries the platform shipped in code have English text only; the web supplies Bangla.
export const fallbackId = (e: CrisisEntry): FallbackId | null => {
  const own = CRISIS_RESOURCES.find((r) => r.id === e.id);
  const id = FALLBACK_IDS.find((f) => f === e.id);
  return own && id && own.name === e.name.en && own.number === e.number ? id : null;
};

export async function loadCrisisEntries(fetcher: typeof fetch = fetch): Promise<CrisisEntry[]> {
  try {
    const response = await fetcher('/v1/crisis-resources');
    return (response.ok && parseCrisis(await response.json())) || packageEntries();
  } catch {
    return packageEntries();
  }
}
