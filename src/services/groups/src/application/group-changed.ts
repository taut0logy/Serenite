import { GroupChanged } from '@serenite/contracts';
import { pending, type Group, type PendingEvent } from './ports.js';

export const groupChanged = (g: Group): PendingEvent =>
  pending(GroupChanged, {
    groupId: g.id,
    status: g.status,
    seed: g.seed,
    minBand: g.minBand,
    maxBand: g.maxBand,
    capacity: g.capacity,
    facilitatorId: g.facilitatorId,
    facilitatorMissingSince: g.facilitatorMissingSince?.toISOString() ?? null,
  });
