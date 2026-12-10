'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ReasonDialog } from '../reason-dialog';
import { StepUpRequired } from '../step-up';
import { useAdminProblem } from '../use-admin-problem';
import { useIdempotencyKey } from '../use-idempotency-key';
import { usersApi, type UserDetail } from './users-api';

type Action =
  'suspend' | 'restore' | 'signOut' | 'resendVerification' | 'resetTwoFactor' | 'remove';

export function PersonActions({
  user,
  onChanged,
  onRemoved,
}: {
  user: UserDetail;
  onChanged: () => void;
  onRemoved: () => void;
}) {
  const t = useTranslations('admin.users.actions');
  const problem = useAdminProblem();
  const withKey = useIdempotencyKey();
  const [asking, setAsking] = useState<Action | null>(null);
  const [until, setUntil] = useState('');
  const suspended = user.status === 'suspended';
  const available: Action[] = [
    suspended ? 'restore' : 'suspend',
    'signOut',
    'resendVerification',
    'resetTwoFactor',
    'remove',
  ];

  const run = (action: Action, reason: string) =>
    withKey(action, (key) => {
      const { id, email } = user;
      switch (action) {
        case 'suspend':
          return usersApi.suspend(
            id,
            key,
            reason,
            until ? new Date(until).toISOString() : undefined,
          );
        case 'restore':
          return usersApi.restore(id, key, reason);
        case 'signOut':
          return usersApi.signOut(id, key, reason);
        case 'resendVerification':
          return usersApi.resendVerification(id, key, reason);
        case 'resetTwoFactor':
          return usersApi.resetTwoFactor(id, key, reason);
        case 'remove':
          return usersApi.remove(id, key, reason, email);
      }
    });

  const confirm = async (reason: string) => {
    if (!asking) return null;
    try {
      await run(asking, reason);
      toast.success(t('done'));
      if (asking === 'remove') onRemoved();
      else onChanged();
      return null;
    } catch (error) {
      return error instanceof StepUpRequired ? null : problem(error);
    }
  };

  return (
    <section className="grid gap-3" aria-labelledby="actions-title">
      <h2 id="actions-title" className="text-lg font-semibold">
        {t('title')}
      </h2>
      <div className="flex flex-wrap gap-3">
        {available.map((action) => (
          <Button
            key={action}
            variant={action === 'remove' ? 'destructive' : 'outline'}
            onClick={() => setAsking(action)}
          >
            {t(`${action}.label`)}
          </Button>
        ))}
      </div>
      {asking && (
        <ReasonDialog
          open
          onOpenChange={(open) => {
            if (open) return;
            setAsking(null);
            setUntil('');
          }}
          title={t(`${asking}.title`)}
          confirmLabel={t(`${asking}.label`)}
          destructive={asking === 'remove'}
          {...(asking === 'remove' && { typed: user.email })}
          onConfirm={confirm}
        >
          <p>{t(`${asking}.body`)}</p>
          {asking === 'suspend' && (
            <div className="grid gap-1.5">
              <Label htmlFor="suspend-until">{t('suspend.until')}</Label>
              <Input
                id="suspend-until"
                type="datetime-local"
                value={until}
                onChange={(e) => setUntil(e.target.value)}
              />
            </div>
          )}
        </ReasonDialog>
      )}
    </section>
  );
}
