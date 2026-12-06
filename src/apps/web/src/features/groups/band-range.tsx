import { useTranslations } from 'next-intl';
import type { GroupView } from './groups-api';

export function BandRange({ group }: { group: Pick<GroupView, 'minBand' | 'maxBand'> }) {
  const t = useTranslations('groups.band');
  const label = (band: GroupView['minBand']) => t(`names.${band}`);
  return (
    <p className="text-sm text-muted-foreground">
      {group.minBand === group.maxBand
        ? t('same', { band: label(group.minBand) })
        : t('range', { from: label(group.minBand), to: label(group.maxBand) })}
    </p>
  );
}
