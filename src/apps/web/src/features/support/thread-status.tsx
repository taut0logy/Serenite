import { useTranslations } from 'next-intl';
import type { Thread } from './support-api';

export function ThreadStatus({
  thread,
  viewer,
}: {
  thread: Thread;
  viewer: 'member' | 'responder';
}) {
  const t = useTranslations(`support.status.${viewer}`);
  return (
    <p
      className="halftone rounded-lg border-2 border-dashed border-foreground/40 bg-muted p-3 text-sm font-semibold"
      role="status"
    >
      {thread.status === 'closed'
        ? t('closed')
        : thread.status === 'claimed'
          ? t('claimed', { name: thread.responderName ?? '' })
          : t('open')}
    </p>
  );
}
