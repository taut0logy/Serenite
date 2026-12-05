import { changeVerdict } from '@serenite/cat-engine';

type Thetas = Record<string, { theta: number }>;
export type DomainVerdict = { domain: string; verdict: ReturnType<typeof changeVerdict> };

export const compareThetas = (previous: Thetas, current: Thetas): DomainVerdict[] =>
  Object.entries(current).map(([domain, { theta }]) => ({
    domain,
    verdict: changeVerdict(previous[domain]?.theta ?? null, theta),
  }));
