import { displayName } from '../domain/display-name.js';
import { sessionState, type SessionState } from '../domain/token-window.js';
import type { Schedule } from '../domain/recurrence.js';
import type { Group, GroupDeps } from './ports.js';

export interface GroupView {
  id: string;
  name: string;
  description: string;
  tags: string[];
  minBand: Group['minBand'];
  maxBand: Group['maxBand'];
  capacity: number;
  waitlist: boolean;
  memberCount: number;
  hasFacilitator: boolean;
  facilitatorName: string | null;
  schedule: Schedule | null;
  nextOccurrence: { id: string; startsAt: string; endsAt: string; session: SessionState } | null;
  isMember: boolean;
  isFacilitator: boolean;
  version: number;
}

type ViewDeps = Pick<GroupDeps, 'directory' | 'memberships' | 'occurrences' | 'clock'>;

export async function toViews(
  { directory, memberships, occurrences, clock }: ViewDeps,
  groups: Group[],
  viewerId?: string,
): Promise<GroupView[]> {
  const ids = groups.map((g) => g.id);
  const [counts, mine, next] = await Promise.all([
    memberships.counts(ids),
    viewerId ? memberships.mine(viewerId) : [],
    occurrences.next(ids, clock()),
  ]);
  const joined = new Set(mine.map((m) => m.groupId));
  return Promise.all(
    groups.map(async (g) => {
      const o = next.get(g.id);
      return {
        id: g.id,
        name: g.name,
        description: g.description,
        tags: g.tags,
        minBand: g.minBand,
        maxBand: g.maxBand,
        capacity: g.capacity,
        waitlist: g.waitlist,
        memberCount: counts.get(g.id) ?? 0,
        hasFacilitator: g.facilitatorId !== null,
        facilitatorName:
          g.facilitatorId === null ? null : displayName(await directory.name(g.facilitatorId)),
        schedule: g.schedule,
        nextOccurrence: o
          ? {
              id: o.id,
              startsAt: o.startsAt.toISOString(),
              endsAt: o.endsAt.toISOString(),
              session: sessionState(o, clock()),
            }
          : null,
        isMember: joined.has(g.id),
        isFacilitator: viewerId !== undefined && g.facilitatorId === viewerId,
        version: g.version,
      };
    }),
  );
}
