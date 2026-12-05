import { BANDS } from '@serenite/assessment-banks';
import { groupChanged } from './group-changed.js';
import { toViews, type GroupView } from './group-view.js';
import { GroupError, type GroupDeps, type GroupFields } from './ports.js';

export const assertBandRange = ({ minBand, maxBand }: GroupFields): void => {
  if (BANDS.indexOf(maxBand) < BANDS.indexOf(minBand)) throw new GroupError('request.invalid');
};

export async function createGroup(
  deps: GroupDeps,
  input: GroupFields & { schedule: unknown },
): Promise<GroupView> {
  const { schedule, ...fields } = input;
  if (schedule !== null) throw new GroupError('group.invalid_schedule');
  assertBandRange(fields);
  const group = {
    ...fields,
    id: deps.newId(),
    facilitatorId: null,
    facilitatorMissingSince: null,
    status: 'active' as const,
    version: 1,
  };
  await deps.groups.create(group, [groupChanged(group)]);
  return (await toViews(deps.directory, [group]))[0]!;
}
