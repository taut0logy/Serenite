export interface Window {
  groupId: string;
  startsAt: Date;
  endsAt: Date;
}

// Groups whose windows overlap another group's; touching ends do not overlap.
export function conflicts(occurrences: Window[]): Map<string, string[]> {
  const found = new Map<string, Set<string>>();
  for (const a of occurrences) {
    for (const b of occurrences) {
      if (a.groupId === b.groupId || a.startsAt >= b.endsAt || b.startsAt >= a.endsAt) continue;
      found.set(a.groupId, (found.get(a.groupId) ?? new Set()).add(b.groupId));
    }
  }
  return new Map([...found].map(([id, others]) => [id, [...others]]));
}
