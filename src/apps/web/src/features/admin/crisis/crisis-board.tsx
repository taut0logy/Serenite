'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Button } from '@/components/ui/button';
import { packageEntries } from '@/features/crisis/crisis-source';
import { useAdminLoad } from '../use-admin-load';
import { useAdminProblem } from '../use-admin-problem';
import { crisisApi } from './crisis-api';
import { DraftEditor } from './draft-editor';
import { fromEntry } from './entry-form';
import { VersionCard } from './version-card';

export function CrisisBoard() {
  const t = useTranslations('admin.crisis');
  const problem = useAdminProblem();
  const { data, error, reload } = useAdminLoad(crisisApi.list);
  const [editing, setEditing] = useState(false);
  if (error) {
    return (
      <LoadFailed message={`${t('loadFailed')} ${problem(error)}`} onRetry={() => void reload()} />
    );
  }
  if (!data) return <LoadingStatus />;

  // Package names have no Bangla text, so a draft from them starts with those boxes empty.
  const base =
    data.active?.entries ??
    packageEntries().map((e) => ({
      ...e,
      name: { ...e.name, bn: '' },
      note: { en: e.note?.en ?? '', bn: '' },
    }));
  const saved = () => {
    setEditing(false);
    void reload();
  };

  return (
    <div className="grid gap-6">
      {editing ? (
        <DraftEditor
          initial={base.map(fromEntry)}
          onSaved={saved}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <Button className="justify-self-start" onClick={() => setEditing(true)}>
          {t('draft.start')}
        </Button>
      )}
      <section className="grid gap-3" aria-labelledby="crisis-live">
        <h2 id="crisis-live" className="text-lg font-semibold">
          {t('live')}
        </h2>
        {data.active ? (
          <VersionCard version={data.active} onChanged={() => void reload()} />
        ) : (
          <p className="text-muted-foreground">{t('builtIn')}</p>
        )}
      </section>
      <section className="grid gap-3" aria-labelledby="crisis-open">
        <h2 id="crisis-open" className="text-lg font-semibold">
          {t('open')}
        </h2>
        {data.drafts.length === 0 && <p className="text-muted-foreground">{t('noneOpen')}</p>}
        {data.drafts.map((v) => (
          <VersionCard key={v.id} version={v} onChanged={() => void reload()} />
        ))}
      </section>
    </div>
  );
}
