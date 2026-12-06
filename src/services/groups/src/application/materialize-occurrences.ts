import { slots, type Schedule } from '../domain/recurrence.js';
import type { GroupDeps, Occurrence } from './ports.js';

const HORIZON_MS = 56 * 86_400_000;

export const planOccurrences = (
  rule: Schedule,
  ruleVersion: number,
  from: Date,
  now: Date,
  newId: () => string,
): Occurrence[] =>
  slots(rule, from, new Date(now.getTime() + HORIZON_MS)).map((slotAt) => ({
    id: newId(),
    groupId: '',
    ruleVersion,
    slotAt,
    startsAt: slotAt,
    endsAt: new Date(slotAt.getTime() + rule.durationMinutes * 60_000),
    status: 'scheduled',
    version: 1,
    liveAt: null,
    endedAt: null,
    endReason: null,
  }));

// Idempotent: slots already stored, cancelled or moved ones included, are left alone.
export async function materializeOccurrences(
  deps: GroupDeps,
  now: Date,
  groupId?: string,
): Promise<void> {
  for (const g of await deps.groups.scheduled(groupId)) {
    const from = g.effectiveFrom && g.effectiveFrom > now ? g.effectiveFrom : now;
    const rows = planOccurrences(g.schedule!, g.ruleVersion, from, now, deps.newId);
    await deps.occurrences.insertNew(
      g.id,
      g.ruleVersion,
      rows.map((r) => ({ ...r, groupId: g.id })),
    );
  }
}
