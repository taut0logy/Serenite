const DOMAINS = ['depression', 'anxiety', 'trauma', 'sleep', 'social', 'selfWorth'] as const;
type Domain = (typeof DOMAINS)[number];

const isDomain = (r: string): r is Domain => (DOMAINS as readonly string[]).includes(r);

export const domainLabelKeys = (reasons: readonly string[]): `domains.${Domain}`[] =>
  reasons.filter(isDomain).map((r) => `domains.${r}` as const);
