'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import type { Bytes } from '@serenite/crypto';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { PageContainer } from '@/components/shell/page-container';
import { Button } from '@/components/ui/button';
import { authClient } from '@/features/auth/auth-client';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { VaultGate } from '@/features/vault/vault-gate';
import { Link } from '@/i18n/navigation';
import { companionApi } from './companion-api';
import { openNotebook, type Notebook } from './companion-codec';
import { NotebookEditor } from './notebook-editor';

type Loaded =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; book: Notebook; revision: number | null; round: number };

function NotebookLoader({ userId, vaultKey }: { userId: string; vaultKey: Bytes }) {
  const t = useTranslations('companion.notebook');
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' });

  const load = useCallback(async () => {
    setLoaded({ status: 'loading' });
    try {
      const row = await companionApi.notebook();
      const book = row ? await openNotebook(vaultKey, userId, row.blob) : { notes: [] };
      setLoaded((prev) => ({
        status: 'ready',
        book,
        revision: row?.revision ?? null,
        round: prev.status === 'ready' ? prev.round + 1 : 0,
      }));
    } catch (cause) {
      redirectIfUnauthorized(cause);
      setLoaded({ status: 'failed' });
    }
  }, [userId, vaultKey]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loaded.status === 'loading') return <LoadingStatus />;
  if (loaded.status === 'failed')
    return <LoadFailed message={t('loadFailed')} onRetry={() => void load()} />;
  return (
    <NotebookEditor
      key={loaded.round}
      userId={userId}
      vaultKey={vaultKey}
      initial={loaded.book}
      revision={loaded.revision}
      onSaved={(book, revision) => setLoaded({ ...loaded, book, revision })}
      onReload={() => void load()}
    />
  );
}

export function NotebookPage() {
  const t = useTranslations('companion.notebook');
  const problems = useTranslations('auth.problems');
  const { data, isPending, refetch } = authClient.useSession();
  return (
    <PageContainer className="grid max-w-2xl gap-6 py-8 sm:py-12">
      <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
      <p className="text-muted-foreground">{t('intro')}</p>
      <Button asChild variant="outline" className="justify-self-start">
        <Link href="/companion">{t('back')}</Link>
      </Button>
      {data ? (
        <VaultGate userId={data.user.id}>
          {(key) => <NotebookLoader userId={data.user.id} vaultKey={key} />}
        </VaultGate>
      ) : isPending ? (
        <LoadingStatus />
      ) : (
        <LoadFailed message={problems('generic')} onRetry={() => void refetch()} />
      )}
    </PageContainer>
  );
}
