'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Bytes } from '@serenite/crypto';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { diaryApi } from './diary-api';
import { openEntry, openRecord, openRollup } from './diary-codec';
import type { MapEntry, MapRollup, Scale } from './map-data';

export function useMap(userId: string, key: Bytes, from: string, to: string, scale: Scale) {
  const [data, setData] = useState<{ entries: MapEntry[]; rollups: MapRollup[] }>({
    entries: [],
    rollups: [],
  });
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const latest = useRef(0);

  const load = useCallback(async () => {
    const mine = ++latest.current;
    setStatus('loading');
    try {
      const [rows, stored] = await Promise.all([
        diaryApi.entries(from, to),
        scale === 'day' ? Promise.resolve([]) : diaryApi.rollups(from, to),
      ]);
      const entries: MapEntry[] = [];
      for (const row of rows) {
        const body = await openEntry(key, userId, row.id, row.entry).catch(() => null);
        if (!body) continue;
        const record = row.record
          ? await openRecord(key, userId, row.id, row.record).catch(() => null)
          : null;
        entries.push({
          day: row.day,
          userMood: body.mood,
          aiMood: record?.mood ?? null,
          themes: record?.themes ?? [],
        });
      }
      const rollups: MapRollup[] = [];
      for (const row of stored) {
        if (row.kind !== 'week' && row.kind !== 'month') continue;
        const record = await openRollup(key, userId, row.kind, row.start, row.blob).catch(
          () => null,
        );
        if (record) {
          rollups.push({
            kind: row.kind,
            start: row.start,
            mood: record.mood ?? null,
            themes: record.themes ?? [],
          });
        }
      }
      if (mine !== latest.current) return;
      setData({ entries, rollups });
      setStatus('ready');
    } catch (cause) {
      if (mine !== latest.current) return;
      redirectIfUnauthorized(cause);
      setStatus('failed');
    }
  }, [from, to, scale, key, userId]);

  useEffect(() => {
    void load();
    return () => {
      latest.current++;
    };
  }, [load]);

  return { ...data, status, reload: load };
}
