'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiProblem } from '@/features/vault/api-problem';
import { pushKey, registerDevice, removeDevice } from './notifications-api';
import {
  PushDenied,
  currentEndpoint,
  deviceIdFor,
  disablePush,
  enablePush,
  forgetDevice,
  pushSupport,
  rememberDevice,
  storedDeviceId,
} from './push';

export type PanelState =
  'checking' | 'unsupported' | 'needs-install' | 'unavailable' | 'off' | 'on' | 'denied' | 'error';

export function usePushPanel() {
  const [state, setState] = useState<PanelState>('checking');
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);

  const detect = useCallback(async () => {
    const support = pushSupport();
    if (support !== 'supported') return setState(support);
    try {
      setKey(await pushKey());
      const endpoint = await currentEndpoint();
      if (endpoint && deviceIdFor(endpoint)) return setState('on');
      setState(Notification.permission === 'denied' ? 'denied' : 'off');
    } catch (error) {
      const gone = error instanceof ApiProblem && error.code === 'notify.push_unavailable';
      setState(gone ? 'unavailable' : 'error');
    }
  }, []);
  useEffect(() => void detect(), [detect]);

  const guarded = async (run: () => Promise<PanelState>) => {
    setBusy(true);
    try {
      setState(await run());
    } catch (error) {
      setState(error instanceof PushDenied ? 'denied' : 'error');
    } finally {
      setBusy(false);
    }
  };

  const enable = () =>
    guarded(async () => {
      const device = await enablePush(key);
      try {
        rememberDevice(device.endpoint, await registerDevice(device));
      } catch (error) {
        await disablePush().catch(() => undefined);
        throw error;
      }
      return 'on';
    });

  const disable = () =>
    guarded(async () => {
      const endpoint = await disablePush();
      const id = (endpoint && deviceIdFor(endpoint)) ?? storedDeviceId();
      if (id) await removeDevice(id).catch(() => undefined);
      forgetDevice();
      return 'off';
    });

  return { state, busy, ready: key !== '', detect, enable, disable };
}
