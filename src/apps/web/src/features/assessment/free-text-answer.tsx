'use client';

import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

export function FreeTextAnswer({
  unclear,
  onSend,
}: {
  unclear: boolean;
  onSend: (text: string) => Promise<void>;
}) {
  const t = useTranslations('assessment.freeText');
  const id = useId();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  if (!open)
    return (
      <Button variant="link" className="justify-self-start px-0" onClick={() => setOpen(true)}>
        {t('toggle')}
      </Button>
    );

  const send = async () => {
    setSending(true);
    await onSend(text.trim());
    setText('');
    setSending(false);
  };

  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{t('label')}</Label>
      <Textarea
        id={id}
        value={text}
        maxLength={500}
        disabled={sending}
        aria-describedby={`${id}-hint`}
        onChange={(e) => setText(e.target.value)}
      />
      <p id={`${id}-hint`} className="text-sm text-muted-foreground">
        {t('hint')}
      </p>
      <p role="status" className="text-sm text-destructive">
        {unclear ? t('unclear') : ''}
      </p>
      <Button
        className="justify-self-start"
        disabled={sending || text.trim() === ''}
        onClick={() => void send()}
      >
        {sending ? t('sending') : t('send')}
      </Button>
    </div>
  );
}
