'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { ServerNotice } from '@serenite/contracts';
import { createMediaSession, type MediaSession } from './media-session';
import type { Latest, MediaEvents } from './meeting-refs';
import type { SignalingClient } from './signaling-client';
import type { LocalMedia } from './use-local-media';

type Producer = Awaited<ReturnType<MediaSession['publish']>>;

interface Options {
  client: RefObject<SignalingClient | null>;
  latest: RefObject<Latest>;
  events: RefObject<MediaEvents>;
  phase: string;
  local: LocalMedia;
}

export function useMediaTransport({ client, latest, events, phase, local }: Options) {
  const [tracks, setTracks] = useState<Record<string, MediaStreamTrack>>({});
  const [epoch, setEpoch] = useState(0);
  const media = useRef<MediaSession | null>(null);
  const mediaReady = useRef<Promise<unknown>>(Promise.resolve());
  const lane = useRef<Promise<unknown>>(Promise.resolve());
  const pubs = useRef<Partial<Record<'mic' | 'cam' | 'screen', Producer>>>({});

  const drop = useCallback(() => {
    media.current?.close();
    pubs.current = {};
    setTracks({});
  }, []);

  const stop = useCallback(() => {
    drop();
    media.current = null;
  }, [drop]);

  const queue = useCallback((job: () => Promise<unknown>) => {
    lane.current = lane.current.then(job).catch(() => undefined);
  }, []);

  const syncProducer = useCallback(
    async (source: 'mic' | 'cam') => {
      const m = media.current;
      const c = client.current;
      if (!m || !c || latest.current.state.phase !== 'room') return;
      await mediaReady.current;
      const { tracks: own, micOn, camOn } = latest.current.local;
      const track = source === 'mic' ? own.audio : own.video;
      const on = source === 'mic' ? micOn : camOn;
      const current = pubs.current[source];
      if (!track) {
        if (current) {
          delete pubs.current[source];
          current.close();
          await c.request('producer.close', { producerId: current.id }).catch(() => undefined);
        }
        return;
      }
      if (!current) {
        if (on) pubs.current[source] = await m.publish(track, source);
        return;
      }
      if (current.track !== track) await current.replaceTrack({ track });
      if (on && current.paused) {
        current.resume();
        await c.request('producer.resume', { producerId: current.id });
      } else if (!on && !current.paused) {
        current.pause();
        await c.request('producer.pause', { producerId: current.id });
      }
    },
    [client, latest],
  );

  const start = useCallback(
    (c: SignalingClient, routerCaps: Record<string, unknown>, ice: Record<string, unknown>[]) => {
      media.current?.close();
      const m = createMediaSession(c);
      media.current = m;
      pubs.current = {};
      const ready = (async () => {
        const rtpCapabilities = await m.load(routerCaps, ice);
        await c.request('ready', { rtpCapabilities });
        await m.recvTransport();
      })();
      mediaReady.current = ready;
      setEpoch((e) => e + 1);
      ready.then(
        () => {
          if (client.current === c) events.current.ready();
        },
        () => {
          if (client.current === c) events.current.failed();
        },
      );
    },
    [client, events],
  );

  const consume = useCallback(
    async (p: Extract<ServerNotice, { notice: 'consumer.new' }>['data']) => {
      const m = media.current;
      const c = client.current;
      if (!m || !c) return;
      await mediaReady.current;
      const consumer = await m.consume(p);
      setTracks((t) => ({ ...t, [consumer.id]: consumer.track }));
      await c.request('consumer.resume', { consumerId: consumer.id });
    },
    [client],
  );

  const closeConsumer = useCallback((consumerId: string) => {
    media.current?.closeConsumer(consumerId);
    setTracks((all) => Object.fromEntries(Object.entries(all).filter(([id]) => id !== consumerId)));
  }, []);

  const stopShare = useCallback(async () => {
    const p = pubs.current.screen;
    delete pubs.current.screen;
    if (!p) return;
    p.track?.stop();
    p.close();
    await client.current?.request('producer.close', { producerId: p.id }).catch(() => undefined);
  }, [client]);

  const startShare = useCallback(async () => {
    const m = media.current;
    if (!m || pubs.current.screen) return;
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const track = display.getVideoTracks()[0]!;
      track.onended = () => void stopShare();
      pubs.current.screen = await m.publish(track, 'screen');
    } catch {
      return;
    }
  }, [stopShare]);

  const { tracks: own, micOn, camOn } = local;
  useEffect(() => {
    if (phase !== 'room') return;
    queue(() => syncProducer('mic'));
  }, [phase, epoch, own.audio, micOn, queue, syncProducer]);
  useEffect(() => {
    if (phase !== 'room') return;
    queue(() => syncProducer('cam'));
  }, [phase, epoch, own.video, camOn, queue, syncProducer]);

  const actions = useMemo(
    () => ({ start, drop, stop, consume, closeConsumer, startShare, stopShare }),
    [start, drop, stop, consume, closeConsumer, startShare, stopShare],
  );

  return { tracks, actions };
}

export type MediaActions = ReturnType<typeof useMediaTransport>['actions'];
