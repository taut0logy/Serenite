'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { SessionButton } from '@/features/meeting/session-button';
import { Link } from '@/i18n/navigation';
import { GroupFacts } from './group-facts';
import type { GroupView } from './groups-api';
import { LeaveDialog } from './leave-dialog';

export function MembershipRow({
  group,
  facilitating = false,
  conflictNames = [],
  onLeft,
}: {
  group: GroupView;
  facilitating?: boolean;
  conflictNames?: string[];
  onLeft: () => void;
}) {
  const t = useTranslations('groups.mine');
  const [leaving, setLeaving] = useState(false);
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle
          asChild
          className="font-display text-2xl leading-tight font-black [overflow-wrap:anywhere] [font-stretch:112%]"
        >
          <h3>{group.name}</h3>
        </CardTitle>
        {facilitating && (
          <p className="inline-flex min-h-7 w-fit items-center rounded-sm border-2 border-ink bg-teal px-2.5 text-sm font-bold text-ink">
            {t('facilitator')}
          </p>
        )}
      </CardHeader>
      <CardContent className="grid flex-1 content-start gap-4">
        <GroupFacts group={group} />
        {conflictNames.length > 0 && (
          <p
            role="note"
            className="rounded-sm border-2 border-ink bg-sun px-3 py-2 text-sm font-semibold text-ink [overflow-wrap:anywhere]"
          >
            {t('overlap', { names: conflictNames.join(', ') })}
          </p>
        )}
        <SessionButton group={group} />
        <div className="mt-auto flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href={`/groups/${group.id}`}>{t('open')}</Link>
          </Button>
          {!facilitating && (
            <Button variant="outline" onClick={() => setLeaving(true)}>
              {t('leave')}
            </Button>
          )}
        </div>
        <LeaveDialog
          groupId={group.id}
          name={group.name}
          open={leaving}
          onOpenChange={setLeaving}
          onLeft={onLeft}
        />
      </CardContent>
    </Card>
  );
}
