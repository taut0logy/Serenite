'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useRouter } from '@/i18n/navigation';
import { archiveGroup, attempt, type Group } from './admin-api';
import { ConfirmDialog } from './confirm-dialog';
import { useGroupProblem } from './use-group-problem';

export function ArchiveDialog({ group }: { group: Group }) {
  const t = useTranslations('groupAdmin.archive');
  const problem = useGroupProblem();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const key = useRef(crypto.randomUUID());

  const confirm = async (): Promise<string | null> => {
    const result = await attempt(() => archiveGroup(key.current, group.id));
    if ('error' in result) {
      key.current = crypto.randomUUID();
      return problem(result.error);
    }
    router.replace('/groups/manage');
    return null;
  };

  return (
    <>
      <Button variant="destructive" className="justify-self-start" onClick={() => setOpen(true)}>
        {t('button')}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t('title', { name: group.name })}
        confirmLabel={t('confirm')}
        destructive
        onConfirm={confirm}
      >
        <p>{t('members', { count: group.memberCount })}</p>
        <p>{t('sessions')}</p>
        <p>{t('final')}</p>
      </ConfirmDialog>
    </>
  );
}
