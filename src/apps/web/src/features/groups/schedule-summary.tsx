import { useLocale, useTranslations } from 'next-intl';
import { formatOccurrence } from './format-occurrence';
import type { GroupView } from './groups-api';

export function ScheduleSummary({ group }: { group: GroupView }) {
  const t = useTranslations('groups.schedule');
  const locale = useLocale();
  const { schedule, nextOccurrence } = group;
  if (!schedule) return <p className="text-sm">{t('none')}</p>;
  const next = nextOccurrence
    ? formatOccurrence(
        nextOccurrence.startsAt,
        nextOccurrence.endsAt,
        locale,
        Intl.DateTimeFormat().resolvedOptions().timeZone,
        schedule.timezone,
      )
    : null;
  return (
    <div className="grid gap-0.5 text-sm">
      <p>{t(`cadence.${schedule.cadence}`, { minutes: schedule.durationMinutes })}</p>
      {next ? (
        <>
          <p>{t('next', { when: next.when })}</p>
          {next.zoneNote && (
            <p className="text-muted-foreground">{t('groupTime', { time: next.zoneNote })}</p>
          )}
        </>
      ) : (
        <p className="text-muted-foreground">{t('noNext')}</p>
      )}
    </div>
  );
}
