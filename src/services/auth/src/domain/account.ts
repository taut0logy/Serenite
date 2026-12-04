const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MIN_AGE_YEARS = 13;
const EARLIEST_BIRTH = '1900-01-01';
const FRESH_SESSION_MS = 5 * 60 * 1000;

const isDateOfBirth = (value: unknown, now: Date): boolean => {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;
  const date = new Date(value);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false;
  const latest = new Date(now);
  latest.setUTCFullYear(now.getUTCFullYear() - MIN_AGE_YEARS);
  return value >= EARLIEST_BIRTH && date <= latest;
};

const isImageUrl = (value: unknown): boolean =>
  typeof value === 'string' &&
  value.length <= 2048 &&
  URL.canParse(value) &&
  new URL(value).protocol === 'https:';

export const isValidProfile = (
  { image, dateOfBirth }: { image?: unknown; dateOfBirth?: unknown },
  now: Date,
): boolean =>
  (image == null || isImageUrl(image)) && (dateOfBirth == null || isDateOfBirth(dateOfBirth, now));

export interface Reauth {
  hasPassword: boolean;
  sessionCreatedAt: Date;
}

export const isFreshSession = (createdAt: Date, now: Date): boolean =>
  now.getTime() - createdAt.getTime() < FRESH_SESSION_MS;

// Accounts without a password prove themselves with a recent sign-in instead.
export const reauthenticated = (r: Reauth, password: string | undefined, now: Date): boolean =>
  r.hasPassword ? password !== undefined : isFreshSession(r.sessionCreatedAt, now);
