export interface Item {
  id: string;
  a: number;
  b: readonly number[];
  tag?: string;
  forced?: boolean;
}

export interface Response {
  itemId: string;
  a: number;
  b: readonly number[];
  value: number;
  responseTimeMs?: number;
}

export interface Estimate {
  theta: number;
  se: number;
}

export interface StopPolicy {
  targetSe: number;
  minItems: number;
  maxItems: number;
}

export type Rng = () => number;
