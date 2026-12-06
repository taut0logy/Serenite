import { isValidSchedule, type Schedule } from '../domain/recurrence.js';
import { activeGroup, canManage } from './access.js';
import { toViews, type GroupView } from './group-view.js';
import { planOccurrences } from './materialize-occurrences.js';
import { GroupError, type Actor, type GroupDeps } from './ports.js';

// `from` is 'now' (replace everything unstarted) or an occurrence id (replace it and what follows).
export async function editSchedule(
  deps: GroupDeps,
  actor: Actor,
  groupId: string,
  schedule: Schedule | null,
  from: string,
): Promise<GroupView> {
  const group = await activeGroup(deps, groupId);
  if (!canManage(actor, group)) throw new GroupError('auth.forbidden');
  if (schedule && !isValidSchedule(schedule)) throw new GroupError('group.invalid_schedule');
  const now = deps.clock();
  let effectiveFrom = now;
  if (from !== 'now') {
    const o = await deps.occurrences.get(from);
    if (o?.groupId !== groupId) throw new GroupError('occurrence.not_found');
    if (o.startsAt <= now) throw new GroupError('occurrence.past');
    effectiveFrom = o.slotAt;
  }
  const ruleVersion = group.ruleVersion + 1;
  const start = effectiveFrom > now ? effectiveFrom : now;
  const rows = schedule ? planOccurrences(schedule, ruleVersion, start, now, deps.newId) : [];
  await deps.occurrences.replaceSeries({
    groupId,
    expectedRuleVersion: group.ruleVersion,
    schedule,
    effectiveFrom,
    now,
    rows: rows.map((r) => ({ ...r, groupId })),
  });
  return (await toViews(deps, [await activeGroup(deps, groupId)], actor.userId))[0]!;
}
