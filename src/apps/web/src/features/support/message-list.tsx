'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { MESSAGE_WINDOW, type Thread } from './support-api';
import { EmptyNote } from '@/components/empty-note';

export function MessageList({ thread }: { thread: Thread }) {
  const t = useTranslations('support.messages');
  const format = useFormatter();
  const who = (m: Thread['messages'][number]) => {
    if (m.mine) return t('you');
    if (m.from === 'member') return thread.memberName;
    if (m.from === 'responder') return thread.responderName ?? t('team');
    return t('former');
  };
  if (thread.messages.length === 0) return <EmptyNote>{t('empty')}</EmptyNote>;
  return (
    <>
      {thread.messages.length >= MESSAGE_WINDOW && (
        <p className="text-sm text-muted-foreground">
          {t('windowFull', { count: MESSAGE_WINDOW })}
        </p>
      )}
      <ol role="log" aria-label={t('label')} className="grid gap-3">
        {thread.messages.map((m) => (
          <li
            key={m.id}
            className={cn(
              'grid min-w-0 max-w-[90%] gap-1 rounded-lg border-2 border-border p-3',
              m.mine ? 'justify-self-end bg-muted' : 'justify-self-start',
            )}
          >
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">{who(m)}</span>
              {' · '}
              <time dateTime={m.sentAt}>
                {format.dateTime(new Date(m.sentAt), { dateStyle: 'medium', timeStyle: 'short' })}
              </time>
            </p>
            <p className="whitespace-pre-wrap wrap-anywhere">{m.text}</p>
          </li>
        ))}
      </ol>
    </>
  );
}
