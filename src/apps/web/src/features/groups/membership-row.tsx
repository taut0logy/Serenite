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
        <CardTitle asChild>
          <h3 className="text-lg [overflow-wrap:anywhere]">{group.name}</h3>
        </CardTitle>
        {facilitating && (
          <p className="inline-flex min-h-8 w-fit items-center rounded-full border px-3 text-sm font-medium">
            {t('facilitator')}
          </p>
        )}
      </CardHeader>
      <CardContent className="grid gap-3">
        <GroupFacts group={group} />
        {conflictNames.length > 0 && (
          <p role="note" className="rounded-md border p-3 text-sm [overflow-wrap:anywhere]">
            {t('overlap', { names: conflictNames.join(', ') })}
          </p>
        )}
        <SessionButton group={group} />
        <div className="flex flex-wrap gap-2">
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
