'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { ApiProblem } from '@/features/vault/api-problem';
import { markUnsent, useUnsentNotice } from './unsent-notice';

const MAX = 2000;

type Failure = 'failed' | 'rateLimited' | 'closed' | 'notHolder';

const failureKey = (error: unknown): Failure => {
  if (!(error instanceof ApiProblem)) return 'failed';
  if (error.status === 429) return 'rateLimited';
  if (error.code === 'support.closed') return 'closed';
  if (error.code === 'support.not_holder') return 'notHolder';
  return 'failed';
};

export function MessageComposer({
  onSend,
}: {
  onSend: (text: string, key: string) => Promise<void>;
}) {
  const t = useTranslations('support.composer');
  const unsent = useUnsentNotice();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const key = useRef<string | null>(null);
  const typed = useRef('');

  // leaving the page for any reason, such as an expired session, drops unsent text
  useEffect(() => {
    const leave = () => typed.current !== '' && markUnsent();
    window.addEventListener('pagehide', leave);
    return () => window.removeEventListener('pagehide', leave);
  }, []);

  const submit = async () => {
    setSending(true);
    setFailure(null);
    key.current ??= crypto.randomUUID();
    try {
      await onSend(text.trim(), key.current);
      setText('');
      typed.current = '';
      key.current = null;
    } catch (cause) {
      // a server answer is cached under its key, so the next attempt needs a new one
      if (cause instanceof ApiProblem) key.current = null;
      redirectIfUnauthorized(cause);
      setFailure(failureKey(cause));
    } finally {
      setSending(false);
    }
  };

  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      {unsent && <p role="status">{t('unsent')}</p>}
      <Label htmlFor="support-message">{t('label')}</Label>
      <Textarea
        id="support-message"
        value={text}
        maxLength={MAX}
        disabled={sending}
        onChange={(e) => {
          setText(e.target.value);
          typed.current = e.target.value;
          key.current = null;
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm text-muted-foreground">
          {t('counter', { count: text.length, max: MAX })}
        </span>
        <Button type="submit" size="lg" disabled={sending || text.trim() === ''}>
          {sending ? t('sending') : failure ? t('retry') : t('send')}
        </Button>
      </div>
      {failure && (
        <p role="alert" className="text-destructive">
          {t(`failure.${failure}`)}
        </p>
      )}
    </form>
  );
}
