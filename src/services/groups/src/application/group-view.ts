import { displayName } from '../domain/display-name.js';
import type { Group, GroupDeps } from './ports.js';

export interface GroupView {
  id: string;
  name: string;
  description: string;
  tags: string[];
  minBand: Group['minBand'];
  maxBand: Group['maxBand'];
  capacity: number;
  memberCount: number;
  hasFacilitator: boolean;
  facilitatorName: string | null;
  schedule: null;
  nextOccurrence: { id: string; startsAt: string; endsAt: string } | null;
  isMember: boolean;
  version: number;
}

export async function toViews(
  { directory, memberships }: Pick<GroupDeps, 'directory' | 'memberships'>,
  groups: Group[],
  viewerId?: string,
): Promise<GroupView[]> {
  const [counts, mine] = await Promise.all([
    memberships.counts(groups.map((g) => g.id)),
    viewerId ? memberships.mine(viewerId) : [],
  ]);
  const joined = new Set(mine.map((m) => m.groupId));
  return Promise.all(
    groups.map(async (g) => ({
      id: g.id,
      name: g.name,
      description: g.description,
      tags: g.tags,
      minBand: g.minBand,
      maxBand: g.maxBand,
      capacity: g.capacity,
      memberCount: counts.get(g.id) ?? 0,
      hasFacilitator: g.facilitatorId !== null,
      facilitatorName:
        g.facilitatorId === null ? null : displayName(await directory.name(g.facilitatorId)),
      schedule: null,
      nextOccurrence: null,
      isMember: joined.has(g.id),
      version: g.version,
    })),
  );
}
