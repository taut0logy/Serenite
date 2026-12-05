import { displayName } from '../domain/display-name.js';
import type { Group, UserDirectory } from './ports.js';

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

export const toViews = (directory: UserDirectory, groups: Group[]): Promise<GroupView[]> =>
  Promise.all(
    groups.map(async (g) => ({
      id: g.id,
      name: g.name,
      description: g.description,
      tags: g.tags,
      minBand: g.minBand,
      maxBand: g.maxBand,
      capacity: g.capacity,
      memberCount: 0,
      hasFacilitator: g.facilitatorId !== null,
      facilitatorName:
        g.facilitatorId === null ? null : displayName(await directory.name(g.facilitatorId)),
      schedule: null,
      nextOccurrence: null,
      isMember: false,
      version: g.version,
    })),
  );
