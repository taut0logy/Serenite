'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ExpiredNotice } from '../diary/expired-notice';
import { contactsApi, type Contact } from './contacts-api';
import { isExpired } from './use-assistant-problem';
import { EmptyNote } from '@/components/empty-note';

export function ContactList({
  contacts,
  onChanged,
}: {
  contacts: Contact[];
  onChanged: () => void;
}) {
  const t = useTranslations('companionContacts');
  const p = useTranslations('assistantProblems');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);

  const remove = async (id: string) => {
    setBusy(id);
    setError(null);
    setExpired(false);
    try {
      await contactsApi.remove(id);
      toast.success(t('removed'));
      onChanged();
    } catch (cause) {
      if (isExpired(cause)) setExpired(true);
      else setError(t('removeFailed'));
    }
    setBusy(null);
  };

  if (contacts.length === 0) return <EmptyNote>{t('empty')}</EmptyNote>;
  return (
    <div className="grid gap-3">
      <ul className="grid gap-3">
        {contacts.map((c) => (
          <li
            key={c.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-border bg-card p-3"
          >
            <div className="grid min-w-0 gap-1">
              <span className="break-words font-medium">{c.name}</span>
              <span className="text-sm text-muted-foreground">
                {t(`states.${c.state}`)} · {t(`channels.${c.channel}`)}
              </span>
              {c.channel === 'sms' && (
                <span className="text-sm text-muted-foreground">{t('smsNote')}</span>
              )}
            </div>
            <Button
              variant="outline"
              disabled={busy !== null}
              aria-label={t('removeLabel', { name: c.name })}
              onClick={() => void remove(c.id)}
            >
              {t('remove')}
            </Button>
          </li>
        ))}
      </ul>
      {expired && <ExpiredNotice message={p('expired')} action={p('signIn')} />}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
