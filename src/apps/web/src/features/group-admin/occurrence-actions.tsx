'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { Occurrence } from './admin-api';
import { CancelDialog } from './cancel-dialog';
import { MoveDialog } from './move-dialog';

export function OccurrenceActions({
  occurrence,
  timeZone,
  canFollow,
  onFollow,
  onChanged,
}: {
  occurrence: Occurrence;
  timeZone: string;
  canFollow: boolean;
  onFollow: () => void;
  onChanged: () => void;
}) {
  const t = useTranslations('groupAdmin.occurrences');
  const [dialog, setDialog] = useState<'move' | 'cancel' | null>(null);
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={() => setDialog('move')}>
        {t('move')}
      </Button>
      <Button variant="outline" onClick={() => setDialog('cancel')}>
        {t('cancel')}
      </Button>
      {canFollow && (
        <Button variant="outline" onClick={onFollow}>
          {t('follow')}
        </Button>
      )}
      {dialog === 'move' && (
        <MoveDialog
          occurrence={occurrence}
          timeZone={timeZone}
          onClose={() => setDialog(null)}
          onChanged={onChanged}
        />
      )}
      {dialog === 'cancel' && (
        <CancelDialog
          occurrence={occurrence}
          onClose={() => setDialog(null)}
          onChanged={onChanged}
        />
      )}
    </div>
  );
}
