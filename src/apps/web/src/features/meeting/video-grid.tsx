'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import type { MeetingState } from './meeting-reducer';
import { VideoTile } from './video-tile';
import { cn } from '@/lib/utils';

type Tile = {
  key: string;
  name: string;
  peerId: string;
  source: 'cam' | 'screen';
  producerId: string | undefined;
  track: MediaStreamTrack | undefined;
  micOff: boolean;
  hand: boolean;
  reconnecting: boolean;
};

const layout = (width: number) => ({
  pageSize: width < 640 ? 4 : width < 1024 ? 6 : Infinity,
  columns: width >= 1280 ? 4 : width >= 768 ? 3 : 2,
});

function useWidth() {
  const [width, setWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const on = () => setWidth(window.innerWidth);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return width;
}

function RemoteTile({ tile, speaking }: { tile: Tile; speaking: boolean }) {
  const { track } = tile;
  const stream = useMemo(() => (track ? new MediaStream([track]) : null), [track]);
  return (
    <VideoTile
      name={tile.name}
      stream={stream}
      micOff={tile.micOff}
      hand={tile.hand}
      speaking={speaking}
      reconnecting={tile.reconnecting}
    />
  );
}

export function VideoGrid({
  state,
  tracks,
  onViewport,
}: {
  state: MeetingState;
  tracks: Record<string, MediaStreamTrack>;
  onViewport: (visible: { producerId: string; width: number }[]) => void;
}) {
  const t = useTranslations('meeting.room');
  const width = useWidth();
  const { pageSize, columns } = layout(width);
  const [page, setPage] = useState(0);

  const tiles = useMemo(() => {
    const trackOf = (peerId: string, source: string) => {
      const consumer = state.consumers.find(
        (c) => c.peerId === peerId && c.source === source && c.kind === 'video',
      );
      return consumer ? tracks[consumer.id] : undefined;
    };
    const producerOf = (peerId: string, source: string) =>
      state.producers.find((p) => p.peerId === peerId && p.source === source && p.kind === 'video')
        ?.id;
    const others = state.peers.filter((p) => p.id !== state.self?.id);
    const people: Tile[] = others.map((p) => ({
      key: p.id,
      name: p.name,
      peerId: p.id,
      source: 'cam',
      producerId: producerOf(p.id, 'cam'),
      track: p.cam ? trackOf(p.id, 'cam') : undefined,
      micOff: !p.mic,
      hand: p.hand,
      reconnecting: !p.connected,
    }));
    const shares: Tile[] = others
      .filter((p) => p.sharing)
      .map((p) => ({
        key: `${p.id}:screen`,
        name: p.name,
        peerId: p.id,
        source: 'screen',
        producerId: producerOf(p.id, 'screen'),
        track: trackOf(p.id, 'screen'),
        micOff: false,
        hand: false,
        reconnecting: false,
      }));
    return [...shares, ...people];
  }, [state.consumers, state.peers, state.producers, state.self?.id, tracks]);

  const pages = Math.max(1, Math.ceil(tiles.length / pageSize));
  const current = Math.min(page, pages - 1);
  const shown = Number.isFinite(pageSize)
    ? tiles.slice(current * pageSize, (current + 1) * pageSize)
    : tiles;

  const cols = shown.length <= 1 ? 1 : shown.length <= 4 ? Math.min(2, columns) : columns;
  const tileWidth = Math.round(Math.min(width, 1152) / cols);
  const wanted = useMemo(
    () =>
      shown
        .filter((tile) => tile.producerId)
        .slice(0, 16)
        .map((tile) => tile.producerId!),
    [shown],
  );
  const wantedKey = wanted.join(',');
  const consumerCount = state.consumers.length;
  useEffect(() => {
    const timer = window.setTimeout(
      () =>
        onViewport(
          wantedKey
            ? wantedKey.split(',').map((producerId) => ({ producerId, width: tileWidth }))
            : [],
        ),
      150,
    );
    return () => window.clearTimeout(timer);
  }, [wantedKey, tileWidth, consumerCount, onViewport]);

  if (tiles.length === 0)
    return (
      <p role="status" className="grid flex-1 place-items-center text-muted-foreground">
        {t('alone')}
      </p>
    );

  return (
    <div className="grid min-w-0 gap-3">
      <ul
        className={cn(
          'grid w-full gap-3',
          cols === 1
            ? 'mx-auto max-w-[clamp(18rem,calc((100dvh-22rem)*16/9),56rem)]'
            : 'max-w-6xl justify-self-center',
        )}
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {shown.map((tile) => (
          <li key={tile.key} className="min-w-0">
            <RemoteTile tile={tile} speaking={state.speaker === tile.peerId} />
          </li>
        ))}
      </ul>
      {pages > 1 && (
        <nav className="flex items-center justify-center gap-2" aria-label={t('pages')}>
          <Button
            variant="outline"
            size="icon"
            aria-label={t('previousPage')}
            disabled={current === 0}
            onClick={() => setPage(current - 1)}
          >
            <ChevronLeftIcon aria-hidden className="rtl:rotate-180" />
          </Button>
          <span aria-live="polite">{t('page', { current: current + 1, total: pages })}</span>
          <Button
            variant="outline"
            size="icon"
            aria-label={t('nextPage')}
            disabled={current === pages - 1}
            onClick={() => setPage(current + 1)}
          >
            <ChevronRightIcon aria-hidden className="rtl:rotate-180" />
          </Button>
        </nav>
      )}
    </div>
  );
}
