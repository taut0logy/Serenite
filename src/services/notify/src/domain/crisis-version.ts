import { CRISIS_RESOURCES } from '@serenite/crisis';

export type CrisisStatus = 'draft' | 'pending' | 'active' | 'retired' | 'cancelled';
export type CrisisKind = 'emergency' | 'crisis' | 'health';
export type Locale = 'en' | 'bn';
export type Localized = Record<Locale, string>;

export interface CrisisEntry {
  id: string;
  name: Localized;
  number: string;
  kind: CrisisKind;
  hours?: string;
  note?: Localized;
}

type Loose = { en?: string | undefined; bn?: string | undefined };

export type EntryInput = Omit<CrisisEntry, 'name' | 'note' | 'hours'> & {
  name: Loose;
  hours?: string | undefined;
  note?: Loose | undefined;
};

export const SIGN_DELAY_MS = 24 * 3_600_000;

const both = (t: Loose | undefined): t is Localized => !!t?.en?.trim() && !!t.bn?.trim();

const actionable = (e: { kind: CrisisKind }): boolean => e.kind !== 'health';

export const completeEntries = (input: EntryInput[]): CrisisEntry[] | null =>
  input.some(actionable) &&
  input.every((e) => both(e.name) && (e.note === undefined || both(e.note)))
    ? (input as CrisisEntry[])
    : null;

const KINDS = ['emergency', 'crisis', 'health'];
const str = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
const pairOk = (v: unknown): boolean =>
  typeof v === 'object' && v !== null && str((v as Loose).en) && str((v as Loose).bn);

// Stored data is re-checked on every read so a bad row can never block the numbers.
export const validEntries = (v: unknown): CrisisEntry[] | null => {
  if (!Array.isArray(v) || v.length === 0) return null;
  const ok = v.every(
    (e: Record<string, unknown> | null) =>
      !!e &&
      typeof e === 'object' &&
      str(e['id']) &&
      pairOk(e['name']) &&
      str(e['number']) &&
      KINDS.includes(e['kind'] as string) &&
      (e['hours'] === undefined || str(e['hours'])) &&
      (e['note'] === undefined || pairOk(e['note'])),
  );
  return ok && v.some(actionable) ? (v as CrisisEntry[]) : null;
};

const DAY = 24 * 3_600_000;

// Latest timezone is UTC+14, so a local "today" is never rejected.
export const verifiedOnOk = (date: string, now: Date): boolean => {
  const t = Date.parse(`${date}T00:00:00Z`);
  return t <= now.getTime() + 14 * 3_600_000 && t >= now.getTime() - 731 * DAY;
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

export type SignDecision =
  | { kind: 'activate' }
  | { kind: 'pending'; liveAt: Date }
  | { kind: 'refuse'; code: 'crisis.second_admin_required' | 'crisis.invalid_state' };

export const decideSign = (
  version: { status: CrisisStatus; draftedBy: string },
  signer: string,
  otherAdmins: number,
  now: Date,
): SignDecision => {
  if (version.status !== 'draft') return { kind: 'refuse', code: 'crisis.invalid_state' };
  if (version.draftedBy !== signer) return { kind: 'activate' };
  return otherAdmins > 0
    ? { kind: 'refuse', code: 'crisis.second_admin_required' }
    : { kind: 'pending', liveAt: new Date(now.getTime() + SIGN_DELAY_MS) };
};

export const canCancel = (status: CrisisStatus): boolean =>
  status === 'draft' || status === 'pending';
