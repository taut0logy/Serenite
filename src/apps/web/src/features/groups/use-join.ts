'use client';

import { useCallback, useRef, useState } from 'react';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { hasResponse, problemCode } from './problem-message';

// One key per dialog open; an answered refusal was cached by the server, so it gets a new key.
export function useJoin(
  run: (key: string) => Promise<unknown>,
  { onDone, onRefused }: { onDone: () => void; onRefused: (error: unknown) => void },
) {
  const key = useRef(crypto.randomUUID());
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [lost, setLost] = useState(false);

  const reset = useCallback(() => {
    key.current = crypto.randomUUID();
    setLost(false);
  }, []);

  const submit = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setLost(false);
    try {
      await run(key.current);
      onDone();
    } catch (error) {
      redirectIfUnauthorized(error);
      if (problemCode(error) === 'group.already_member') onDone();
      else if (hasResponse(error)) {
        key.current = crypto.randomUUID();
        onRefused(error);
      } else setLost(true);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }, [run, onDone, onRefused]);

  return { pending, lost, reset, submit };
}
