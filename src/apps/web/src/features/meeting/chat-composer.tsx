'use client';

import { useState } from 'react';
import { SendIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { liveProblemKey } from './live-problem';

export const CHAT_MAX = 1000;

export function ChatComposer({
  enabled,
  onSend,
}: {
  enabled: boolean;
  onSend: (text: string) => Promise<unknown>;
}) {
  const t = useTranslations('meeting.inroom.chat');
  const tm = useTranslations('meeting.inroom');
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<ReturnType<typeof liveProblemKey> | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async () => {
    if (!text.trim() || pending) return;
    setPending(true);
    setProblem(null);
    try {
      await onSend(text);
      setText('');
    } catch (error) {
      setProblem(liveProblemKey(error));
    } finally {
      setPending(false);
    }
  };

  return (
    <form
      className="grid gap-2 p-4 pt-0"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <p role="status" className="text-sm text-muted-foreground">
        {enabled ? '' : t('off')}
      </p>
      {problem && (
        <p role="alert" className="text-sm text-destructive">
          {tm(problem)}
        </p>
      )}
      <Textarea
        aria-label={t('message')}
        className="min-h-16"
        maxLength={CHAT_MAX}
        disabled={!enabled}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            void submit();
          }
        }}
      />
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-muted-foreground" dir="ltr">
          {text.length}/{CHAT_MAX}
        </span>
        <Button type="submit" disabled={!enabled || pending || !text.trim()}>
          <SendIcon aria-hidden />
          {t('send')}
        </Button>
      </div>
    </form>
  );
}
