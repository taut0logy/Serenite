'use client';

import { useEffect, useRef } from 'react';

interface Page {
  visibilityState: string;
  addEventListener: (type: 'visibilitychange', listener: () => void) => void;
  removeEventListener: (type: 'visibilitychange', listener: () => void) => void;
}

// One request in flight; waits while the page is hidden and runs at once when it shows again.
export function startPoll(load: () => Promise<void>, intervalMs: number, page: Page): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let inFlight = false;
  let stopped = false;
  const visible = () => page.visibilityState === 'visible';
  const schedule = () => {
    clearTimeout(timer);
    if (!stopped && visible()) timer = setTimeout(() => void tick(), intervalMs);
  };
  const tick = async () => {
    if (inFlight || stopped) return;
    inFlight = true;
    try {
      await load();
    } catch {
      // the next tick tries again
    } finally {
      inFlight = false;
      schedule();
    }
  };
  const onChange = () => {
    clearTimeout(timer);
    if (visible()) void tick();
  };
  page.addEventListener('visibilitychange', onChange);
  schedule();
  return () => {
    stopped = true;
    clearTimeout(timer);
    page.removeEventListener('visibilitychange', onChange);
  };
}

export function usePoll(load: () => Promise<void>, intervalMs: number): void {
  const latest = useRef(load);
  useEffect(() => {
    latest.current = load;
  });
  useEffect(() => startPoll(() => latest.current(), intervalMs, document), [intervalMs]);
}
