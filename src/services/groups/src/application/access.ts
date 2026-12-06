import { GroupError, type Actor, type Group, type GroupDeps, type Occurrence } from './ports.js';

export const canManage = (actor: Actor, group: Group): boolean =>
  actor.roles.includes('admin') || group.facilitatorId === actor.userId;

export async function activeGroup(deps: GroupDeps, id: string): Promise<Group> {
  const group = await deps.groups.get(id);
  if (!group || group.status !== 'active') throw new GroupError('group.not_found');
  return group;
}

export async function manageable(
  deps: GroupDeps,
  actor: Actor,
  occurrenceId: string,
): Promise<Occurrence> {
  const o = await deps.occurrences.get(occurrenceId);
  const group = o && (await deps.groups.get(o.groupId));
  if (!o || !group || group.status !== 'active') throw new GroupError('occurrence.not_found');
  if (!canManage(actor, group)) throw new GroupError('auth.forbidden');
  return o;
}
