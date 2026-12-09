'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale } from 'next-intl';
import type { Bytes } from '@serenite/crypto';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { loadHistory } from '@/features/assessment/results-api';
import { localToday } from '../diary/dates';
import { companionApi, type Persona } from './companion-api';
import { openNotebook, sealNotebook, type Notebook } from './companion-codec';
import { runMemoryPass } from './memory-pass';
import { seedNotes, type SeedText } from './seed-notes';
import { loadTranscript } from './transcript-store';
import type { NotebookRef } from './use-conversation';

export type Loaded =
  { status: 'loading' } | { status: 'failed' } | { status: 'ready'; persona: Persona | null };

async function firstNotebook(key: Bytes, userId: string, text: SeedText): Promise<NotebookRef> {
  const latest = await loadHistory().then(
    (page) => page.items[0] ?? null,
    () => null,
  );
  const book: Notebook = { notes: seedNotes(latest, text, localToday()) };
  try {
    const saved = await companionApi.putNotebook(await sealNotebook(key, userId, book), 'create');
    return { book, revision: saved.revision };
  } catch {
    const row = await companionApi.notebook();
    if (!row) throw new Error('notebook unavailable');
    return { book: await openNotebook(key, userId, row.blob), revision: row.revision };
  }
}

async function catchUp(key: Bytes, userId: string, ref: NotebookRef) {
  const pending = (await companionApi.conversations()).filter((c) => c.pendingMemory);
  for (const c of pending) {
    try {
      const out = await runMemoryPass({
        api: companionApi,
        key,
        userId,
        conversationId: c.id,
        transcript: await loadTranscript(companionApi, key, userId, c.id),
        notebook: ref.book,
        revision: ref.revision,
      });
      if (out.kind === 'saved') Object.assign(ref, { book: out.notebook, revision: out.revision });
    } catch (cause) {
      redirectIfUnauthorized(cause);
    }
  }
}

export function useCompanion(userId: string, key: Bytes, seedText: SeedText) {
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' });
  const notebook = useRef<NotebookRef>({ book: { notes: [] }, revision: null });
  const locale = useLocale();

  const load = useCallback(async () => {
    setLoaded({ status: 'loading' });
    try {
      const persona = await companionApi.persona();
      if (persona) {
        const row = await companionApi.notebook();
        notebook.current = row
          ? { book: await openNotebook(key, userId, row.blob), revision: row.revision }
          : await firstNotebook(key, userId, seedText);
        await catchUp(key, userId, notebook.current);
      }
      setLoaded({ status: 'ready', persona });
    } catch (cause) {
      redirectIfUnauthorized(cause);
      setLoaded({ status: 'failed' });
    }
  }, [key, userId, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  const savePersona = async (persona: Persona) => {
    await companionApi.putPersona(persona);
    notebook.current = await firstNotebook(key, userId, seedText);
    setLoaded({ status: 'ready', persona });
  };

  return { loaded, notebook, load, savePersona };
}
