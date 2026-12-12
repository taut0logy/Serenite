'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { ExpiredNotice } from '../diary/expired-notice';
import { Avatar } from './avatar';
import type { Voice } from './voices';
import { ChatInput } from './chat-input';
import type { Phase } from './conversation-state';
import { SafetyPanel } from './safety-panel';
import { VoiceControls } from './voice-controls';
import type { MemoryState, useConversation } from './use-conversation';
import { EmptyNote } from '@/components/empty-note';

type Conversation = ReturnType<typeof useConversation>;

const KNOWN_ERRORS = [
  'too_long',
  'rate_limited',
  'model_unavailable',
  'busy',
  'too_large',
] as const;
const typing: Phase[] = ['idle', 'ready'];

export function ChatView({
  name,
  voice,
  conversation,
  onDirtyChange,
}: {
  name: string;
  voice: Voice;
  conversation: Conversation;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const t = useTranslations('companion');
  const { state, memory, send, reconnect, end, finish, notNow, restart } = conversation;
  const { phase, messages, safety, error } = state;
  const bottom = useRef<HTMLDivElement>(null);
  const calm = safety.level >= 2;
  const talking = phase === 'ready' || phase === 'replying' || phase === 'idle';

  useEffect(() => {
    bottom.current?.scrollIntoView?.({ block: 'end' });
  }, [messages]);

  const known = KNOWN_ERRORS.find((e) => `assistant.${e}` === error);
  const voiceOff = error === 'assistant.voice_unavailable';

  return (
    <div className="grid gap-4">
      <section className="overflow-hidden rounded-lg border-2 border-foreground bg-card shadow-[6px_6px_0_var(--color-pink)]">
        <div className="halftone flex items-center gap-4 border-b-2 border-foreground bg-teal p-3 text-ink sm:p-4">
          <Avatar
            voice={voice}
            expression={state.expression}
            label={t('avatar', { name })}
            mouthOpen={conversation.voice.mouth}
          />
          <p className="min-w-0 font-display text-2xl font-black break-words [font-stretch:112%]">
            {name}
          </p>
        </div>
        <div
          role="log"
          aria-live="polite"
          aria-label={t('log')}
          className="grid max-h-[50vh] min-h-32 grid-cols-1 content-start gap-3 overflow-y-auto p-3 sm:p-4"
        >
          {messages.length === 0 && <EmptyNote>{t('empty', { name })}</EmptyNote>}
          {messages.map((m) => (
            <p
              key={m.id}
              className={cn(
                'max-w-[85%] rounded-lg border-2 px-3 py-2 break-words whitespace-pre-wrap',
                m.role === 'user'
                  ? 'justify-self-end rounded-br-none border-ink bg-sun text-ink'
                  : 'justify-self-start rounded-bl-none border-foreground bg-muted',
              )}
            >
              <span className="sr-only">{m.role === 'user' ? t('you') : name}: </span>
              {m.text}
            </p>
          ))}
          <div ref={bottom} />
        </div>
      </section>
      <SafetyPanel safety={safety} onNotNow={notNow} />
      {known && (
        <p role="alert" className="error-text">
          {t(`errors.${known}`)}
        </p>
      )}
      {voiceOff && (
        <p role="alert" className="error-text">
          {t('voice.serverOff')}
        </p>
      )}
      {error && !known && !voiceOff && (
        <p role="alert" className="error-text">
          {t('errors.generic')}
        </p>
      )}
      {phase === 'expired' && <ExpiredNotice message={t('expired')} action={t('signIn')} />}
      {phase === 'replaced' && (
        <Alert>
          <AlertDescription>{t('replaced')}</AlertDescription>
        </Alert>
      )}
      {(phase === 'expired' || phase === 'lost' || phase === 'replaced') && (
        <Button size="lg" className="justify-self-start" onClick={reconnect}>
          {phase === 'lost' ? t('reconnect') : t('continueHere')}
        </Button>
      )}
      {phase === 'ended' ? (
        <Ended memory={memory} onRetry={() => void finish()} onRestart={restart} />
      ) : (
        <>
          {conversation.voice.state !== 'on' && (
            <ChatInput
              disabled={!typing.includes(phase)}
              onSend={send}
              onDirtyChange={onDirtyChange}
            />
          )}
          <VoiceControls voice={conversation.voice} busy={!typing.includes(phase)} />
          {talking && messages.length > 0 && !calm && (
            <Button variant="outline" size="lg" className="justify-self-start" onClick={end}>
              {t('end')}
            </Button>
          )}
        </>
      )}
    </div>
  );
}

function Ended({
  memory,
  onRetry,
  onRestart,
}: {
  memory: MemoryState;
  onRetry: () => void;
  onRestart: () => void;
}) {
  const t = useTranslations('companion.ended');
  return (
    <div
      role="status"
      className="grid gap-3 rounded-lg border-2 border-foreground bg-card p-4 shadow-[6px_6px_0_var(--color-sun)] sm:p-5"
    >
      <p className="section-title">{t('title')}</p>
      <p>{t(memory === 'running' || memory === 'idle' ? 'saving' : memory)}</p>
      <div className="flex flex-wrap gap-3">
        {memory === 'failed' && (
          <Button variant="outline" size="lg" onClick={onRetry}>
            {t('retry')}
          </Button>
        )}
        <Button size="lg" disabled={memory === 'running'} onClick={onRestart}>
          {t('again')}
        </Button>
        <Button asChild variant="outline" size="lg">
          <Link href="/companion/notebook">{t('notebook')}</Link>
        </Button>
      </div>
    </div>
  );
}
