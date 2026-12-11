'use client';

import { useFormatter, useNow, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ReasonDialog } from '../reason-dialog';
import { useAdminAction } from '../use-admin-action';
import { useWhen } from '../use-when';
import { crisisApi, type CrisisVersion } from './crisis-api';

const today = () => new Date().toLocaleDateString('en-CA');

export function VersionCard({
  version,
  onChanged,
}: {
  version: CrisisVersion;
  onChanged: () => void;
}) {
  const t = useTranslations('admin.crisis.version');
  const kinds = useTranslations('admin.crisis.kinds');
  const when = useWhen();
  const format = useFormatter();
  const now = useNow();
  const act = useAdminAction();
  const [asking, setAsking] = useState<'sign' | 'cancel' | null>(null);
  const [verifiedOn, setVerifiedOn] = useState(today);
  const { status } = version;

  const confirm = (reason: string) =>
    asking === 'sign'
      ? verifiedOn
        ? act('sign', (key) => crisisApi.sign(version.id, key, reason, verifiedOn), onChanged)
        : Promise.resolve(t('verifiedOnRequired'))
      : act('cancel', (key) => crisisApi.cancel(version.id, key, reason), onChanged);

  return (
    <article className="grid gap-3 rounded-lg border-2 border-border bg-card p-4">
      <div className="grid gap-1">
        <h3 className="font-medium">{t(`status.${status}`)}</h3>
        <p className="break-all text-sm text-muted-foreground">
          {t('draftedBy', { id: version.draftedBy })} - {when(version.createdAt)}
        </p>
        {status === 'pending' && version.liveAt && (
          <p role="status" className="text-sm font-medium">
            {t('liveAt', {
              relative: format.relativeTime(new Date(version.liveAt), now),
              when: when(version.liveAt),
            })}
          </p>
        )}
        {status === 'active' && version.verifiedOn && (
          <p className="text-sm text-muted-foreground">
            {t('verifiedOn', { date: version.verifiedOn })}
          </p>
        )}
      </div>
      <ul className="grid gap-1 text-sm">
        {version.entries.map((e) => (
          <li key={e.id} className="break-words">
            {e.name.en} / {e.name.bn} - {e.number} ({kinds(e.kind)})
          </li>
        ))}
      </ul>
      {(status === 'draft' || status === 'pending') && (
        <div className="flex flex-wrap gap-3">
          {status === 'draft' && (
            <Button onClick={() => setAsking('sign')}>{t('sign.label')}</Button>
          )}
          <Button variant="outline" onClick={() => setAsking('cancel')}>
            {t('cancel.label')}
          </Button>
        </div>
      )}
      {asking && (
        <ReasonDialog
          open
          onOpenChange={(open) => !open && setAsking(null)}
          title={t(`${asking}.title`)}
          confirmLabel={t(`${asking}.label`)}
          destructive={asking === 'cancel'}
          onConfirm={confirm}
        >
          <p>{t(`${asking}.body`)}</p>
          {asking === 'sign' && (
            <div className="grid gap-1.5">
              <Label htmlFor="crisis-verified-on">{t('sign.verifiedOn')}</Label>
              <Input
                id="crisis-verified-on"
                type="date"
                max={today()}
                value={verifiedOn}
                onChange={(e) => setVerifiedOn(e.target.value)}
              />
            </div>
          )}
        </ReasonDialog>
      )}
    </article>
  );
}
