'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/features/group-admin/confirm-dialog';
import { useAdminAction } from '../use-admin-action';
import { useWhen } from '../use-when';
import { announcementsApi, type Announcement } from './announcements-api';
import { announcementStatus } from './announcement-status';
import { EmptyNote } from '@/components/empty-note';

export function AnnouncementList({
  items,
  onChanged,
}: {
  items: Announcement[];
  onChanged: () => void;
}) {
  const t = useTranslations('admin.announcements.list');
  const form = useTranslations('admin.announcements.form');
  const locale = useLocale();
  const when = useWhen();
  const act = useAdminAction();
  const [cancelling, setCancelling] = useState<Announcement | null>(null);

  if (items.length === 0) return <EmptyNote>{t('empty')}</EmptyNote>;
  return (
    <>
      <ul className="grid gap-3">
        {items.map((a) => {
          const status = announcementStatus(a);
          return (
            <li
              key={a.id}
              className="grid gap-2 rounded-lg border-2 border-border bg-card p-3 text-sm"
            >
              <p className="break-words font-medium">{a.title[locale] || a.title.en}</p>
              <p className="text-muted-foreground">
                {t(`status.${status}`)} - {when(a.sendAt)} - {form(`audiences.${a.audience}`)}
              </p>
              <p className="text-muted-foreground">
                {a.channels.map((c) => form(`channelNames.${c}`)).join(', ')}
                {a.service && ` - ${t('service')}`}
              </p>
              {status === 'scheduled' && (
                <Button
                  variant="outline"
                  className="justify-self-start"
                  onClick={() => setCancelling(a)}
                >
                  {t('cancel.label')}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {cancelling && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setCancelling(null)}
          title={t('cancel.title')}
          confirmLabel={t('cancel.label')}
          destructive
          onConfirm={() =>
            act(
              `cancel-${cancelling.id}`,
              (key) => announcementsApi.cancel(cancelling.id, key),
              onChanged,
            )
          }
        >
          <p>{t('cancel.body')}</p>
        </ConfirmDialog>
      )}
    </>
  );
}
