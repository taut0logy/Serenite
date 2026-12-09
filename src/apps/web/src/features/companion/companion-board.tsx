'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { Bytes } from '@serenite/crypto';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Link, useRouter } from '@/i18n/navigation';
import type { Persona } from './companion-api';
import { ChatView } from './chat-view';
import { DEFAULT_NAME, DEFAULT_NAME_ALT } from './default-name';
import { PersonaSetup } from './persona-setup';
import { useCompanion } from './use-companion';
import { useConversation, type NotebookRef } from './use-conversation';

const DEFAULT_PERSONA: Persona = {
  name: DEFAULT_NAME,
  nameAlt: DEFAULT_NAME_ALT,
  voice: 'female',
  language: 'en',
  tone: 'gentle',
  diaryLink: false,
};

export function CompanionBoard({ userId, vaultKey }: { userId: string; vaultKey: Bytes }) {
  const t = useTranslations('companion');
  const results = useTranslations('results.band');
  const priorities = useTranslations('assessment.priorities.names');
  const { loaded, notebook, load, savePersona } = useCompanion(userId, vaultKey, {
    band: (b) => t('seed.band', { band: results(`${b}.label`) }),
    priority: (p) => t('seed.priority', { area: priorities(p) }),
  });

  if (loaded.status === 'loading') return <LoadingStatus />;
  if (loaded.status === 'failed')
    return <LoadFailed message={t('loadFailed')} onRetry={() => void load()} />;
  if (!loaded.persona) return <PersonaSetup initial={DEFAULT_PERSONA} onSave={savePersona} />;
  return <Talk userId={userId} vaultKey={vaultKey} persona={loaded.persona} notebook={notebook} />;
}

function Talk({
  userId,
  vaultKey,
  persona,
  notebook,
}: {
  userId: string;
  vaultKey: Bytes;
  persona: Persona;
  notebook: MutableRefObject<NotebookRef>;
}) {
  const t = useTranslations('companion');
  const router = useRouter();
  const conversation = useConversation(userId, vaultKey, persona, notebook);
  const draft = useRef(false);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (draft.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  return (
    <div className="grid gap-6">
      <ChatView
        name={persona.name}
        voice={persona.voice}
        conversation={conversation}
        onDirtyChange={(dirty) => (draft.current = dirty)}
      />
      <Button
        asChild
        variant="outline"
        className="justify-self-start"
        onClick={(e) => {
          if (!draft.current) return;
          e.preventDefault();
          setAsking(true);
        }}
      >
        <Link href="/companion/notebook">{t('notebookLink')}</Link>
      </Button>
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('leave.title')}</DialogTitle>
            <DialogDescription>{t('leave.body')}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button size="lg" autoFocus onClick={() => setAsking(false)}>
              {t('leave.keep')}
            </Button>
            <Button
              variant="outline"
              size="lg"
              onClick={() => {
                draft.current = false;
                router.push('/companion/notebook');
              }}
            >
              {t('leave.discard')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
