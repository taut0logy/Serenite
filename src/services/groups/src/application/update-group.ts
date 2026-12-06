import { GROUP_POLICY, type Band } from '@serenite/assessment-banks';
import { requiresLead } from '@serenite/matching';
import { assertValid } from './create-group.js';
import { groupChanged } from './group-changed.js';
import { toViews, type GroupView } from './group-view.js';
import {
  GroupError,
  VersionConflictError,
  type Group,
  type GroupDeps,
  type GroupFields,
  type GroupPatch,
} from './ports.js';

// A band edit can make a leaderless group need a lead, or stop needing one.
const vacancySince = (group: Group, maxBand: Band, now: Date): Date | null =>
  group.facilitatorId === null && requiresLead({ maxLevel: maxBand }, GROUP_POLICY)
    ? (group.facilitatorMissingSince ?? now)
    : null;

// Applies a patch to an active group and returns the stored state.
export async function applyPatch(
  deps: GroupDeps,
  id: string,
  expectedVersion: number,
  patch: GroupPatch,
) {
  const group = await deps.groups.get(id);
  if (!group || group.status !== 'active') throw new GroupError('group.not_found');
  if (group.version !== expectedVersion) throw new VersionConflictError();
  if (Object.keys(patch).length === 0) return group;
  const stored =
    patch.maxBand !== undefined && patch.facilitatorMissingSince === undefined
      ? { ...patch, facilitatorMissingSince: vacancySince(group, patch.maxBand, deps.clock()) }
      : patch;
  const next = { ...group, ...stored, version: expectedVersion + 1 };
  assertValid(next);
  await deps.groups.update(id, expectedVersion, stored, [groupChanged(next)]);
  return next;
}

export async function updateGroup(
  deps: GroupDeps,
  id: string,
  expectedVersion: number,
  patch: { [K in keyof GroupFields]?: GroupFields[K] | undefined },
  viewerId?: string,
): Promise<GroupView> {
  return (
    await toViews(
      deps,
      [await applyPatch(deps, id, expectedVersion, patch as GroupPatch)],
      viewerId,
    )
  )[0]!;
}
