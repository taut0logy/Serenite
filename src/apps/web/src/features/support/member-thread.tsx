'use client';

import { useTranslations } from 'next-intl';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Button } from '@/components/ui/button';
import { CrisisResources } from '@/features/assessment/crisis-resources';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { Link } from '@/i18n/navigation';
import { MessageComposer } from './message-composer';
import { MessageList } from './message-list';
import { loadMine, sendMessage } from './support-api';
import { StaleNote } from './stale-note';
import { ThreadStatus } from './thread-status';
import { useLive } from './use-live';

const POLL_MS = 10_000;
const KINDS = ['support_claimed', 'support_reply'] as const;

export function MemberThread({ settingUp }: { settingUp: boolean }) {
  const t = useTranslations('support');
  const problem = useProblemMessage();
  const { state, reload, retry, stale } = useLive(loadMine, POLL_MS, KINDS);
  const thread = state.status === 'ready' ? state.data : null;

  return (
    <>
      <section className="grid gap-3" aria-labelledby="support-resources">
        <h2 id="support-resources" className="text-lg font-semibold">
          {t('resources')}
        </h2>
        <CrisisResources />
      </section>
      <p>{t('notEmergency')}</p>
      {state.status === 'loading' && <LoadingStatus />}
      {state.status === 'failed' && (
        <LoadFailed
          message={`${t('loadFailed')} ${problem(state.failure)}`}
          onRetry={() => void retry()}
        />
      )}
      {state.status === 'ready' && !thread && (
        <section className="grid justify-items-start gap-3" aria-labelledby="support-empty">
          <h2 id="support-empty" className="text-lg font-semibold">
            {settingUp ? t('settingUp.title') : t('empty.title')}
          </h2>
          <p role={settingUp ? 'status' : undefined}>
            {settingUp ? t('settingUp.body') : t('empty.body')}
          </p>
          {!settingUp && (
            <Button asChild variant="outline" size="lg">
              <Link href="/assessment">{t('empty.start')}</Link>
            </Button>
          )}
        </section>
      )}
      {thread && (
        <section className="grid gap-4" aria-label={t('conversation')}>
          <p>{t('visibility')}</p>
          <ThreadStatus thread={thread} viewer="member" />
          <StaleNote stale={stale} />
          <MessageList thread={thread} />
          {thread.status !== 'closed' && (
            <MessageComposer
              onSend={async (text, key) => {
                try {
                  await sendMessage(thread.id, text, key);
                } finally {
                  await reload();
                }
              }}
            />
          )}
        </section>
      )}
    </>
  );
}
