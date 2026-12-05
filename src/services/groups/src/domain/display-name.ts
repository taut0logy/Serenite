export const displayName = (name: string | null): string =>
  name?.trim().split(/\s+/)[0]?.slice(0, 40) || 'Member';
