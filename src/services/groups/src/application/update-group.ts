import { GROUP_POLICY, type Band } from '@serenite/assessment-banks';
import { requiresLead } from '@serenite/matching';
import { adminAudit, type AuditCtx } from './admin-audit.js';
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
  type PendingEvent,
} from './ports.js';

const vacancySince = (group: Group, maxBand: Band, now: Date): Date | null =>
  group.facilitatorId === null && requiresLead({ maxLevel: maxBand }, GROUP_POLICY)
    ? (group.facilitatorMissingSince ?? now)
    : null;

export async function applyPatch(
  deps: GroupDeps,
  id: string,
  expectedVersion: number,
  patch: GroupPatch,
  extra: PendingEvent[] = [],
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
  await deps.groups.update(id, expectedVersion, stored, [groupChanged(next), ...extra]);
  return next;
}

export async function updateGroup(
  deps: GroupDeps,
  id: string,
  expectedVersion: number,
  patch: { [K in keyof GroupFields]?: GroupFields[K] | undefined },
  viewerId?: string,
  ctx?: AuditCtx,
): Promise<GroupView> {
  const audit =
    ctx && patch.capacity !== undefined
      ? [
          adminAudit(ctx, deps.clock(), {
            action: 'group.capacity.changed',
            targetType: 'group',
            targetId: id,
          }),
        ]
      : [];
  const next = await applyPatch(deps, id, expectedVersion, patch as GroupPatch, audit);
  return (await toViews(deps, [next], viewerId))[0]!;
}
