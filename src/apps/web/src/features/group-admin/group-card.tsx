'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import type { Group } from './admin-api';

export function GroupCard({ group }: { group: Group }) {
  const t = useTranslations('groupAdmin.list');
  const bands = useTranslations('groupAdmin.bands');
  const format = useFormatter();
  const next = group.nextOccurrence;
  const timeZone = group.schedule?.timezone;
  return (
    <Card>
      <CardHeader>
        <CardTitle asChild>
          <h2 className="text-lg break-words">{group.name}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <ul className="grid gap-1 text-sm text-muted-foreground">
          <li>{t('members', { count: group.memberCount, capacity: group.capacity })}</li>
          <li>{t('bandRange', { min: bands(group.minBand), max: bands(group.maxBand) })}</li>
          <li>
            {group.facilitatorName
              ? t('facilitator', { name: group.facilitatorName })
              : t('noFacilitator')}
          </li>
          <li>
            {next
              ? t('next', {
                  when: format.dateTime(new Date(next.startsAt), {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                    ...(timeZone && { timeZone }),
                  }),
                })
              : t('noSession')}
          </li>
        </ul>
        <Button asChild variant="outline" className="justify-self-start">
          <Link href={`/groups/manage/${group.id}`} aria-label={t('manage', { name: group.name })}>
            {t('manageLabel')}
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
