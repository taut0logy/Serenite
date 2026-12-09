'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

const MAX = 2000;

export function ChatInput({
  disabled,
  onSend,
  onDirtyChange,
}: {
  disabled: boolean;
  onSend: (text: string) => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const t = useTranslations('companion.input');
  const [text, setText] = useState('');
  const dirty = text.trim() !== '';

  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty]);

  const submit = () => {
    if (!dirty || disabled) return;
    onSend(text.trim());
    setText('');
  };

  return (
    <form
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <Label htmlFor="companion-input">{t('label')}</Label>
      <Textarea
        id="companion-input"
        value={text}
        maxLength={MAX}
        className="min-h-24"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            submit();
          }
        }}
      />
      <Button type="submit" size="lg" className="justify-self-start" disabled={disabled || !dirty}>
        {t('send')}
      </Button>
    </form>
  );
}
