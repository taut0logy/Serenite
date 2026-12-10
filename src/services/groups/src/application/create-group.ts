import { BANDS } from '@serenite/assessment-banks';
import { adminAudit, type AuditCtx } from './admin-audit.js';
import { groupChanged } from './group-changed.js';
import { toViews, type GroupView } from './group-view.js';
import { isValidSchedule, type Schedule } from '../domain/recurrence.js';
import { materializeOccurrences } from './materialize-occurrences.js';
import { GroupError, type GroupDeps, type GroupFields } from './ports.js';

export const assertValid = ({ minBand, maxBand, capacity }: GroupFields): void => {
  const bands = BANDS.indexOf(maxBand) >= BANDS.indexOf(minBand);
  if (!bands || !Number.isInteger(capacity) || capacity < 3 || capacity > 12) {
    throw new GroupError('request.invalid');
  }
};

export async function createGroup(
  deps: GroupDeps,
  input: GroupFields & { schedule: Schedule | null },
  viewerId?: string,
  ctx?: AuditCtx,
): Promise<GroupView> {
  const { schedule, ...fields } = input;
  if (schedule && !isValidSchedule(schedule)) throw new GroupError('group.invalid_schedule');
  assertValid(fields);
  const now = deps.clock();
  const group = {
    ...fields,
    id: deps.newId(),
    waitlist: false,
    facilitatorId: null,
    facilitatorMissingSince: null,
    status: 'active' as const,
    schedule,
    ruleVersion: schedule ? 1 : 0,
    effectiveFrom: schedule ? now : null,
    version: 1,
  };
  const audit = ctx
    ? [adminAudit(ctx, now, { action: 'group.created', targetType: 'group', targetId: group.id })]
    : [];
  await deps.groups.create(group, [groupChanged(group), ...audit]);
  if (schedule) await materializeOccurrences(deps, now, group.id);
  return (await toViews(deps, [group], viewerId))[0]!;
}
