import {
  CalendarClockIcon,
  LeafIcon,
  UserRoundIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import type * as React from 'react';
import { BandRange } from './band-range';
import type { GroupView } from './groups-api';
import { ScheduleSummary } from './schedule-summary';

function Fact({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 gap-3 text-sm">
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
      <div className="min-w-0 [overflow-wrap:anywhere]">{children}</div>
    </div>
  );
}

export function GroupFacts({ group }: { group: GroupView }) {
  const t = useTranslations('groups.facts');
  return (
    <div className="grid gap-2.5">
      <Fact icon={LeafIcon}>
        <BandRange group={group} />
      </Fact>
      <Fact icon={CalendarClockIcon}>
        <ScheduleSummary group={group} />
      </Fact>
      <Fact icon={UsersIcon}>
        <p>{t('members', { count: group.memberCount, capacity: group.capacity })}</p>
      </Fact>
      <Fact icon={UserRoundIcon}>
        <p>
          {group.facilitatorName
            ? t('facilitator', { name: group.facilitatorName })
            : t('noFacilitator')}
        </p>
      </Fact>
    </div>
  );
}
