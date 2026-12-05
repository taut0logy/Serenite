import { DOMAINS } from '@serenite/assessment-banks';
import type { EventEnvelope, GroupChanged } from '@serenite/contracts';
import { toVector } from '@serenite/matching';
import type { z } from 'zod';
import type { Projections } from './ports.js';

type Changed = EventEnvelope<z.infer<typeof GroupChanged.data>>;

export async function reachFloor(p: Projections, groupId: string, floor: number): Promise<void> {
  if ((await p.activeCount(groupId)) >= floor) await p.markReachedFloor(groupId);
}

export async function projectGroup(p: Projections, event: Changed, floor: number): Promise<void> {
  const { data } = event;
  await p.lockGroup(data.groupId);
  const current = await p.group(data.groupId);
  if (current && event.aggregateVersion <= current.version) return;
  await p.saveGroup({
    groupId: data.groupId,
    status: data.status,
    seed: toVector(data.seed, DOMAINS),
    minBand: data.minBand,
    maxBand: data.maxBand,
    capacity: data.capacity,
    facilitatorId: data.facilitatorId,
    facilitatorMissingSince: data.facilitatorMissingSince
      ? new Date(data.facilitatorMissingSince)
      : null,
    reachedFloor: current?.reachedFloor ?? false,
    version: event.aggregateVersion,
  });
  await reachFloor(p, data.groupId, floor);
}
