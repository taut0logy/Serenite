'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Button } from '@/components/ui/button';
import { authClient } from '@/features/auth/auth-client';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { Link } from '@/i18n/navigation';
import { ClaimButton } from './claim-button';
import { CloseDialog } from './close-dialog';
import { MessageComposer } from './message-composer';
import { MessageList } from './message-list';
import { NotAvailable } from './not-available';
import { loadThread, sendMessage } from './support-api';
import { ThreadStatus } from './thread-status';
import { useLive } from './use-live';

const POLL_MS = 10_000;

// Names reach the client as a first word only, so the session name is cut the same way.
const sameName = (responderName: string | null, sessionName: string | undefined) =>
  responderName !== null && responderName === sessionName?.trim().split(/\s+/)[0]?.slice(0, 40);

export function ResponderThread({ threadId }: { threadId: string }) {
  const t = useTranslations('support.responder');
  const problem = useProblemMessage();
  const { data: session } = authClient.useSession();
  const fetcher = useCallback(() => loadThread(threadId), [threadId]);
  const { state, reload, retry } = useLive(fetcher, POLL_MS);
  const [notice, setNotice] = useState<string | null>(null);

  const back = (
    <Button asChild variant="ghost" className="justify-self-start">
      <Link href="/support/queue">{t('back')}</Link>
    </Button>
  );

  if (state.status === 'loading') return <LoadingStatus />;
  if (state.status === 'failed') {
    const status = (state.failure as { status?: unknown }).status;
    if (status === 403 || status === 404) return <NotAvailable />;
    return (
      <LoadFailed
        message={`${t('loadFailed')} ${problem(state.failure)}`}
        onRetry={() => void retry()}
      />
    );
  }

  const thread = state.data;
  const holder = thread.status === 'claimed' && sameName(thread.responderName, session?.user.name);
  return (
    <>
      {back}
      <h2 className="text-lg font-semibold break-words">
        {t('with', { name: thread.memberName })}
      </h2>
      <ThreadStatus thread={thread} viewer="responder" />
      <MessageList thread={thread} />
      {notice && <p role="alert">{notice}</p>}
      {thread.status === 'open' && (
        <ClaimButton
          threadId={thread.id}
          onDone={async (failure) => {
            setNotice(failure);
            await reload();
          }}
        />
      )}
      {thread.status === 'claimed' && !holder && <p>{t('readOnly')}</p>}
      {holder && (
        <>
          <MessageComposer
            onSend={async (text, key) => {
              try {
                await sendMessage(thread.id, text, key);
              } finally {
                await reload();
              }
            }}
          />
          <CloseDialog threadId={thread.id} onDone={reload} />
        </>
      )}
    </>
  );
}
