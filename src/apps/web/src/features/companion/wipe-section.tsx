'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AccountSection } from '@/features/account/account-section';
import { ExpiredNotice } from '../diary/expired-notice';
import { companionApi } from './companion-api';
import { isExpired } from './use-assistant-problem';

export function WipeSection() {
  const t = useTranslations('companionSettings.wipe');
  const p = useTranslations('assistantProblems');
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState(false);
  const [expired, setExpired] = useState(false);
  const word = t('word');
  const confirmed = typed.trim().normalize('NFC').toLowerCase() === word.normalize('NFC');

  const close = (next: boolean) => {
    setOpen(next);
    setTyped('');
    setFailure(false);
    setExpired(false);
  };

  const confirm = async () => {
    setPending(true);
    setFailure(false);
    setExpired(false);
    try {
      await companionApi.deleteAll();
      close(false);
      toast.success(t('done'));
    } catch (cause) {
      if (isExpired(cause)) setExpired(true);
      else setFailure(true);
    }
    setPending(false);
  };

  return (
    <AccountSection title={t('title')} description={t('body')} tone="danger">
      <p className="text-sm text-muted-foreground">{t('keep')}</p>
      <Button variant="destructive" className="justify-self-start" onClick={() => close(true)}>
        {t('start')}
      </Button>
      <Dialog open={open} onOpenChange={close}>
        <DialogContent>
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (confirmed) void confirm();
            }}
          >
            <DialogHeader>
              <DialogTitle>{t('dialogTitle')}</DialogTitle>
              <DialogDescription>
                {t('body')} {t('keep')}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-2">
              <Label htmlFor="companion-wipe-word">{t('type', { word })}</Label>
              <Input
                id="companion-wipe-word"
                value={typed}
                autoComplete="off"
                onChange={(e) => setTyped(e.target.value)}
              />
            </div>
            {expired && <ExpiredNotice message={p('expired')} action={p('signIn')} />}
            {failure && (
              <p role="alert" className="text-destructive">
                {t('failed')}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" size="lg" onClick={() => close(false)}>
                {t('cancel')}
              </Button>
              <Button
                type="submit"
                variant="destructive"
                size="lg"
                disabled={pending || !confirmed}
              >
                {t('confirm')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AccountSection>
  );
}
