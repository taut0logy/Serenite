'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { AccountSection } from '@/features/account/account-section';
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
import { authClient } from '@/features/auth/auth-client';
import { companionApi } from '../companion/companion-api';
import { purgeDiaryNotes } from '../companion/purge-diary-notes';
import { readVault } from '../vault/use-vault';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { ApiProblem } from '@/features/vault/api-problem';
import { diaryApi } from './diary-api';
import { ExpiredNotice } from './expired-notice';

export function DeleteEverythingSection() {
  const t = useTranslations('account.diaryDelete');
  const problem = useProblemMessage();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const { data: session } = authClient.useSession();
  const word = t('word');
  const confirmed = typed.trim().normalize('NFC').toLowerCase() === word.normalize('NFC');

  const close = (next: boolean) => {
    setOpen(next);
    setTyped('');
    setMessage(null);
    setExpired(false);
  };

  const dropNotes = async () => {
    try {
      const userId = session?.user.id;
      const read = userId ? await readVault(userId) : null;
      if (userId && read?.key) await purgeDiaryNotes(read.key, userId, companionApi);
      else if (userId) toast.message(t('notesLeft'));
    } catch {
      toast.message(t('notesLeft'));
    }
  };

  const confirm = async () => {
    setPending(true);
    setMessage(null);
    setExpired(false);
    try {
      await diaryApi.deleteAll();
      close(false);
      toast.success(t('done'));
      await dropNotes();
    } catch (cause) {
      if (cause instanceof ApiProblem && cause.status === 401) setExpired(true);
      else setMessage(problem(cause));
    }
    setPending(false);
  };

  return (
    <AccountSection title={t('title')} description={t('description')} tone="danger">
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
              <DialogDescription>{t('body')}</DialogDescription>
            </DialogHeader>
            <div className="grid gap-2">
              <Label htmlFor="diary-delete-word">{t('type', { word })}</Label>
              <Input
                id="diary-delete-word"
                value={typed}
                autoComplete="off"
                onChange={(e) => setTyped(e.target.value)}
              />
            </div>
            {expired && <ExpiredNotice message={t('expired')} action={t('signIn')} />}
            {message && (
              <p role="alert" className="error-text">
                {message}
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
