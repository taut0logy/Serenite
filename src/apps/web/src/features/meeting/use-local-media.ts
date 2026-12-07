'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export type LocalStatus = 'idle' | 'asking' | 'ready' | 'denied' | 'absent';
type Tracks = { audio: MediaStreamTrack | null; video: MediaStreamTrack | null };
type Kind = keyof Tracks;

const constraint = (id?: string) => (id ? { deviceId: { exact: id } } : true);
const DENIED = ['NotAllowedError', 'SecurityError', 'PermissionDeniedError'];

export function useLocalMedia() {
  const [status, setStatus] = useState<LocalStatus>('idle');
  const [tracks, setTracks] = useState<Tracks>({ audio: null, video: null });
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [audioOnly, setAudioOnlyState] = useState(false);
  const [suspended, setSuspended] = useState(false);
  const [lost, setLost] = useState<{ seq: number; kind: Kind } | null>(null);
  const live = useRef(tracks);
  const streams = useRef<MediaStream[]>([]);
  const revived = useRef({ audio: 0, video: 0 });

  const commit = useCallback((next: Tracks) => {
    live.current = next;
    setTracks(next);
    void navigator.mediaDevices?.enumerateDevices().then(setDevices);
  }, []);

  const start = useCallback(
    async (onlyAudio = false) => {
      setStatus('asking');
      const attempts: MediaStreamConstraints[] = onlyAudio
        ? [{ audio: true }]
        : [
            { audio: true, video: true },
            { audio: true, video: true },
            { audio: true },
            { video: true },
          ];
      let denied = false;
      for (const attempt of attempts) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia(attempt);
          streams.current = [stream];
          commit({
            audio: stream.getAudioTracks()[0] ?? null,
            video: stream.getVideoTracks()[0] ?? null,
          });
          setStatus('ready');
          return;
        } catch (error) {
          denied = DENIED.includes((error as { name?: string } | null)?.name ?? '');
          if (!denied) await new Promise((r) => setTimeout(r, 400));
        }
      }
      setStatus(denied ? 'denied' : 'absent');
    },
    [commit],
  );

  const swap = useCallback(
    async (kind: Kind, id?: string) => {
      const stream = await navigator.mediaDevices.getUserMedia(
        kind === 'audio' ? { audio: constraint(id) } : { video: constraint(id) },
      );
      const track = (kind === 'audio' ? stream.getAudioTracks() : stream.getVideoTracks())[0]!;
      streams.current.push(stream);
      live.current[kind]?.stop();
      commit({ ...live.current, [kind]: track });
      return track;
    },
    [commit],
  );

  const pick = useCallback(
    (kind: Kind, id: string) => swap(kind, id).catch(() => undefined),
    [swap],
  );

  const setMic = useCallback(
    (on: boolean) => {
      if (on && !live.current.audio) {
        void swap('audio').then(
          () => setMicOn(true),
          () => undefined,
        );
        return;
      }
      if (live.current.audio) live.current.audio.enabled = on;
      setMicOn(on);
    },
    [swap],
  );

  const setCam = useCallback(
    async (on: boolean) => {
      if (on && !live.current.video) {
        const track = await swap('video').catch(() => null);
        if (!track) return;
        setAudioOnlyState(false);
      }
      if (live.current.video) live.current.video.enabled = on;
      setCamOn(on);
    },
    [swap],
  );

  const setAudioOnly = useCallback(
    async (on: boolean) => {
      setAudioOnlyState(on);
      if (on) {
        live.current.video?.stop();
        commit({ ...live.current, video: null });
      } else await setCam(true);
    },
    [commit, setCam],
  );

  const stop = useCallback(() => {
    live.current.audio?.stop();
    live.current.video?.stop();
    commit({ audio: null, video: null });
    setStatus('idle');
  }, [commit]);

  useEffect(() => {
    const undo = (['audio', 'video'] as const).flatMap((kind) => {
      const track = tracks[kind];
      if (!track) return [];
      const onEnded = () => {
        if (live.current[kind] !== track || document.visibilityState === 'hidden') return;
        const lose = () => {
          commit({ ...live.current, [kind]: null });
          if (kind === 'audio') setMicOn(false);
          else setCamOn(false);
          setLost((l) => ({ seq: (l?.seq ?? 0) + 1, kind }));
        };
        if (revived.current[kind]++ >= 3) lose();
        else void swap(kind).catch(lose);
      };
      track.addEventListener('ended', onEnded);
      return [() => track.removeEventListener('ended', onEnded)];
    });
    return () => undo.forEach((fn) => fn());
  }, [tracks, swap, commit]);

  useEffect(() => {
    const video = tracks.video;
    setSuspended(video?.muted ?? false);
    if (!video) return;
    const on = () => setSuspended(true);
    const off = () => setSuspended(false);
    video.addEventListener('mute', on);
    video.addEventListener('unmute', off);
    return () => {
      video.removeEventListener('mute', on);
      video.removeEventListener('unmute', off);
    };
  }, [tracks.video]);

  useEffect(() => {
    const back = () => {
      if (document.visibilityState !== 'visible') return;
      revived.current = { audio: 0, video: 0 };
      (['audio', 'video'] as const).forEach((kind) => {
        if (live.current[kind]?.readyState === 'ended') void swap(kind).catch(() => undefined);
      });
    };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [swap]);

  useEffect(() => {
    const devicesApi = navigator.mediaDevices;
    const refresh = () => void devicesApi.enumerateDevices().then(setDevices);
    devicesApi.addEventListener('devicechange', refresh);
    const later = setTimeout(refresh, 1500);
    return () => {
      devicesApi.removeEventListener('devicechange', refresh);
      clearTimeout(later);
    };
  }, [tracks]);

  useEffect(
    () => () => {
      live.current.audio?.stop();
      live.current.video?.stop();
    },
    [],
  );

  const stream = useMemo(
    () =>
      typeof MediaStream === 'undefined'
        ? null
        : new MediaStream([tracks.audio, tracks.video].filter((t) => t !== null)),
    [tracks],
  );

  return {
    status,
    tracks,
    stream,
    devices,
    micOn,
    camOn,
    audioOnly,
    suspended,
    lost,
    start,
    pick,
    setMic,
    setCam,
    setAudioOnly,
    stop,
  };
}

export type LocalMedia = ReturnType<typeof useLocalMedia>;
