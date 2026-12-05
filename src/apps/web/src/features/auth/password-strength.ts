export const MIN_PASSWORD = 12;
export const MAX_PASSWORD = 128;

export type Strength = 0 | 1 | 2 | 3;

const CLASSES = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z\d]/];

export function passwordStrength(password: string): Strength {
  if (password.length < MIN_PASSWORD) return 0;
  if (new Set(password).size < 5) return 1;
  const varied = CLASSES.filter((re) => re.test(password)).length >= 3;
  return (1 + Number(password.length >= 16) + Number(varied)) as Strength;
}
