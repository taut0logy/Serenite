'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { ApiProblem } from '@/features/vault/api-problem';
import { diaryApi } from './diary-api';

export function DeleteEntryDialog({
  id,
  revision,
  onDone,
}: {
  id: string;
  revision: number;
  onDone: () => void;
}) {
  const t = useTranslations('diary.delete');
  const problem = useProblemMessage();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const confirm = async () => {
    setPending(true);
    setMessage(null);
    try {
      await diaryApi.deleteEntry(id, revision);
      setOpen(false);
      onDone();
    } catch (cause) {
      if (cause instanceof ApiProblem && cause.status === 404) onDone();
      else if (cause instanceof ApiProblem && cause.status === 412) setMessage(t('changed'));
      else {
        redirectIfUnauthorized(cause);
        setMessage(problem(cause));
      }
    }
    setPending(false);
  };

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        {t('action')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('title')}</DialogTitle>
            <DialogDescription>{t('body')}</DialogDescription>
          </DialogHeader>
          {message && <p role="alert">{message}</p>}
          <DialogFooter>
            <Button variant="outline" size="lg" onClick={() => setOpen(false)}>
              {t('cancel')}
            </Button>
            <Button size="lg" disabled={pending} onClick={() => void confirm()}>
              {t('confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
