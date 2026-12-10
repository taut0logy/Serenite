'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ReasonDialog } from '../reason-dialog';
import { useAdminAction } from '../use-admin-action';
import { useAdminLoad } from '../use-admin-load';
import { useAdminProblem } from '../use-admin-problem';
import { AnnouncementList } from './announcement-list';
import { blankDraft, toBody } from './announcement-form';
import { announcementsApi } from './announcements-api';
import { ComposeForm } from './compose-form';

export function AnnouncementBoard() {
  const t = useTranslations('admin.announcements');
  const problem = useAdminProblem();
  const act = useAdminAction();
  const { data, error, reload } = useAdminLoad(announcementsApi.list);
  const [draft, setDraft] = useState(blankDraft);
  const [count, setCount] = useState<number | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const review = async () => {
    setPreviewing(true);
    setPreviewError(null);
    try {
      setCount((await announcementsApi.preview(draft.audience)).audienceCount);
    } catch (failure) {
      setPreviewError(problem(failure));
    }
    setPreviewing(false);
  };

  const send = (reason: string) =>
    act(
      `send-${JSON.stringify([draft, reason])}`,
      (key) => announcementsApi.create(key, toBody(draft, reason)),
      () => {
        setDraft(blankDraft());
        void reload();
      },
    );

  return (
    <div className="grid gap-8">
      <section className="grid gap-3" aria-labelledby="ann-compose">
        <h2 id="ann-compose" className="text-lg font-semibold">
          {t('compose')}
        </h2>
        {previewError && (
          <Alert variant="destructive">
            <AlertDescription>{previewError}</AlertDescription>
          </Alert>
        )}
        <ComposeForm
          draft={draft}
          pending={previewing}
          onChange={setDraft}
          onReview={() => void review()}
        />
      </section>
      <section className="grid gap-3" aria-labelledby="ann-list">
        <h2 id="ann-list" className="text-lg font-semibold">
          {t('list.title')}
        </h2>
        {error ? (
          <LoadFailed
            message={`${t('loadFailed')} ${problem(error)}`}
            onRetry={() => void reload()}
          />
        ) : !data ? (
          <LoadingStatus />
        ) : (
          <AnnouncementList items={data.items} onChanged={() => void reload()} />
        )}
      </section>
      {count !== null && (
        <ReasonDialog
          open
          onOpenChange={(open) => !open && setCount(null)}
          title={t('confirm.title')}
          confirmLabel={t('confirm.send')}
          onConfirm={send}
        >
          <p>{t(`confirm.audience.${draft.audience}`, { count })}</p>
          <p>{t(draft.sendAt ? 'confirm.later' : 'confirm.now')}</p>
          {draft.audience === 'everyone' && <p>{t('confirm.fresh')}</p>}
        </ReasonDialog>
      )}
    </div>
  );
}
