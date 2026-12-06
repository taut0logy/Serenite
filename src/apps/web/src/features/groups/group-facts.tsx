import { useTranslations } from 'next-intl';
import { BandRange } from './band-range';
import type { GroupView } from './groups-api';
import { ScheduleSummary } from './schedule-summary';

export function GroupFacts({ group }: { group: GroupView }) {
  const t = useTranslations('groups.facts');
  return (
    <div className="grid gap-1.5">
      <BandRange group={group} />
      <ScheduleSummary group={group} />
      <p className="text-sm">
        {t('members', { count: group.memberCount, capacity: group.capacity })}
      </p>
      <p className="text-sm">
        {group.facilitatorName
          ? t('facilitator', { name: group.facilitatorName })
          : t('noFacilitator')}
      </p>
    </div>
  );
}
