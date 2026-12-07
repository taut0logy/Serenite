'use client';

import { useState } from 'react';
import { UsersIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ActionDialog } from '@/features/groups/action-dialog';
import { joinProblemKey } from './join-problem';
import { MeetError } from './signaling-client';

type Waiter = { id: string; name: string };

export function WaitingPanel({
  waiting,
  onAdmit,
  onDeny,
  onAdmitAll,
}: {
  waiting: Waiter[];
  onAdmit: (id: string) => Promise<unknown>;
  onDeny: (id: string) => Promise<unknown>;
  onAdmitAll: () => Promise<unknown>;
}) {
  const t = useTranslations('meeting.panel');
  const tm = useTranslations('meeting');
  const [denying, setDenying] = useState<Waiter | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const run = async (job: () => Promise<unknown>) => {
    setPending(true);
    setProblem(null);
    try {
      await job();
    } catch (error) {
      setProblem(error instanceof MeetError ? error.code : 'meet.unavailable');
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <p role="status" className="sr-only">
        {waiting.length > 0 ? t('announce', { count: waiting.length }) : ''}
      </p>
      {waiting.length > 0 && (
        <Card className="min-w-0">
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <UsersIcon className="size-4" aria-hidden />
              {t('title')}
              <span className="inline-flex min-h-6 min-w-6 items-center justify-center rounded-full bg-primary px-2 text-sm text-primary-foreground">
                {waiting.length}
              </span>
            </CardTitle>
            {waiting.length > 1 && (
              <Button variant="outline" disabled={pending} onClick={() => void run(onAdmitAll)}>
                {t('admitAll')}
              </Button>
            )}
          </CardHeader>
          <CardContent className="grid gap-2">
            {problem && (
              <p role="alert" className="text-sm text-destructive">
                {tm(joinProblemKey(problem))}
              </p>
            )}
            <ul className="grid gap-2">
              {waiting.map((w) => (
                <li key={w.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 [overflow-wrap:anywhere]">{w.name}</span>
                  <span className="flex gap-2">
                    <Button
                      aria-label={t('admitFor', { name: w.name })}
                      disabled={pending}
                      onClick={() => void run(() => onAdmit(w.id))}
                    >
                      {t('admit')}
                    </Button>
                    <Button
                      variant="outline"
                      aria-label={t('denyFor', { name: w.name })}
                      disabled={pending}
                      onClick={() => setDenying(w)}
                    >
                      {t('deny')}
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      <ActionDialog
        open={denying !== null}
        onOpenChange={(open) => !open && setDenying(null)}
        title={t('denyTitle', { name: denying?.name ?? '' })}
        description={t('denyBody')}
        confirmLabel={t('denyConfirm')}
        pending={pending}
        onConfirm={() => {
          const target = denying;
          setDenying(null);
          if (target) void run(() => onDeny(target.id));
        }}
      />
    </>
  );
}
