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
import { closeThread } from './support-api';

export function CloseDialog({
  threadId,
  onDone,
}: {
  threadId: string;
  onDone: () => Promise<void>;
}) {
  const t = useTranslations('support.close');
  const problem = useProblemMessage();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const confirm = async () => {
    setPending(true);
    setMessage(null);
    try {
      await closeThread(threadId);
      setOpen(false);
      await onDone();
    } catch (cause) {
      redirectIfUnauthorized(cause);
      setMessage(problem(cause));
    }
    setPending(false);
  };

  return (
    <>
      <Button
        variant="outline"
        size="lg"
        className="justify-self-start"
        onClick={() => setOpen(true)}
      >
        {t('action')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('title')}</DialogTitle>
            <DialogDescription>{t('body')}</DialogDescription>
          </DialogHeader>
          {message && (
            <p role="alert" className="error-text">
              {message}
            </p>
          )}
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
