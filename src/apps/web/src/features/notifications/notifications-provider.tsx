'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useLocale } from 'next-intl';
import { RT_PATH, type NotificationKind } from '@serenite/contracts';
import { authClient } from '@/features/auth/auth-client';
import { accessToken } from '@/lib/api';
import { sendDefaults, summary } from './notifications-api';
import { sendDefaultsOnce } from './once-per-session';
import { keepOwnSubscription, pushSupport } from './push';
import { createRealtimeClient } from './realtime-client';

export type LiveNotification = { id: string; kind: NotificationKind };
type Listener = (n: LiveNotification) => void;

interface Value {
  signedIn: boolean;
  unread: number | null;
  refresh: () => Promise<void>;
  subscribe: (listener: Listener) => () => void;
  reset: () => void;
}

const idle: Value = {
  signedIn: false,
  unread: null,
  refresh: () => Promise.resolve(),
  subscribe: () => () => undefined,
  reset: () => undefined,
};

const Context = createContext<Value>(idle);
export const useNotifications = () => useContext(Context);

const socketUrl = () =>
  `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${RT_PATH}`;

export function NotificationsProvider({ children }: { children: React.ReactNode }) {
  const { data } = authClient.useSession();
  const userId = data?.user.id ?? null;
  const locale = useLocale();
  const [unread, setUnread] = useState<number | null>(null);
  const listeners = useRef(new Set<Listener>());
  const stopRef = useRef<() => void>(() => undefined);

  const refresh = useCallback(
    async () =>
      setUnread(
        await summary().then(
          (s) => s.unread,
          () => null,
        ),
      ),
    [],
  );
  const subscribe = useCallback((listener: Listener) => {
    listeners.current.add(listener);
    return () => void listeners.current.delete(listener);
  }, []);
  const reset = useCallback(() => {
    stopRef.current();
    setUnread(null);
  }, []);

  useEffect(() => {
    if (!userId) return;
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    void sendDefaultsOnce(
      userId,
      { locale, timeZone },
      (d) => sendDefaults(d.locale, d.timeZone),
      sessionStorage,
    );
  }, [userId, locale]);

  useEffect(() => {
    if (!userId) return;
    void refresh();
    if (pushSupport() === 'supported') void keepOwnSubscription(userId).catch(() => undefined);
    const client = createRealtimeClient({
      url: socketUrl(),
      token: accessToken,
      onReady: () => void refresh(),
      onNotification: (n) => {
        void refresh();
        listeners.current.forEach((listener) => listener(n));
      },
    });
    stopRef.current = client.stop;
    client.start();
    return reset;
  }, [userId, refresh, reset]);

  const value = useMemo(
    () => ({ signedIn: userId !== null, unread, refresh, subscribe, reset }),
    [userId, unread, refresh, subscribe, reset],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
