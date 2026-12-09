export const DEFAULT_NAME = 'Serenite';
export const DEFAULT_NAME_ALT = 'সেরেনিটি';

export function withName<T extends { name: string; nameAlt: string }>(draft: T, name: string): T {
  if (name === DEFAULT_NAME) return { ...draft, name, nameAlt: DEFAULT_NAME_ALT };
  return { ...draft, name, nameAlt: draft.name === DEFAULT_NAME ? '' : draft.nameAlt };
}

const CODES = ['name_invalid', 'name_reserved', 'rename_limit'] as const;
export type NameProblem = (typeof CODES)[number];

export function nameProblem(error: unknown): NameProblem | null {
  const code = (error as { code?: unknown } | null)?.code;
  const name = typeof code === 'string' ? code.replace(/^assistant\./, '') : '';
  return CODES.find((c) => c === name) ?? null;
}
