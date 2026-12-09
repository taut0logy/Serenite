'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Bytes } from '@serenite/crypto';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { diaryApi } from './diary-api';
import { openEntry, openRecord, type DiaryRecord, type EntryBody } from './diary-codec';

export interface DayEntry {
  id: string;
  revision: number;
  body: EntryBody | null;
  record: DiaryRecord | null;
}

export function useDay(userId: string, key: Bytes, day: string) {
  const [entries, setEntries] = useState<DayEntry[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const latest = useRef(0);

  const load = useCallback(async () => {
    const mine = ++latest.current;
    try {
      const rows = await diaryApi.entries(day, day);
      const opened = await Promise.all(
        rows.map(async (row): Promise<DayEntry> => {
          const body = await openEntry(key, userId, row.id, row.entry).catch(() => null);
          const record = row.record
            ? await openRecord(key, userId, row.id, row.record).catch(() => null)
            : null;
          return { id: row.id, revision: row.revision, body, record };
        }),
      );
      if (mine !== latest.current) return;
      setEntries(opened);
      setStatus('ready');
    } catch (cause) {
      if (mine !== latest.current) return;
      redirectIfUnauthorized(cause);
      setStatus('failed');
    }
  }, [day, key, userId]);

  useEffect(() => {
    setStatus('loading');
    void load();
    return () => {
      latest.current++;
    };
  }, [load]);

  return { entries, status, reload: load };
}
