export type PushSupport = 'supported' | 'unsupported' | 'needs-install';

interface Env {
  serviceWorker: boolean;
  pushManager: boolean;
  ios: boolean;
  standalone: boolean;
}

const DEVICE_KEY = 'serenite.push.device';

export class PushDenied extends Error {}

export function pushSupportFor(env: Env): PushSupport {
  if (env.ios && !env.standalone) return 'needs-install';
  return env.serviceWorker && env.pushManager ? 'supported' : 'unsupported';
}

export function pushSupport(): PushSupport {
  const ua = navigator.userAgent;
  return pushSupportFor({
    serviceWorker: 'serviceWorker' in navigator,
    pushManager: 'PushManager' in window,
    ios:
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
    standalone:
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as { standalone?: boolean }).standalone === true,
  });
}

const toBytes = (b64url: string) =>
  Uint8Array.from(atob(b64url.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export async function enablePush(publicKey: string) {
  if ((await Notification.requestPermission()) !== 'granted') throw new PushDenied();
  await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: toBytes(publicKey),
  });
  const { endpoint, keys } = subscription.toJSON();
  if (!endpoint || !keys?.p256dh || !keys.auth) throw new Error('push subscription incomplete');
  return { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}

export async function disablePush(): Promise<string | null> {
  const registration = await navigator.serviceWorker.getRegistration('/');
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return null;
  await subscription.unsubscribe();
  return subscription.endpoint;
}

interface SavedDevice {
  endpoint?: string;
  id?: string;
  userId?: string;
}

export const rememberDevice = (endpoint: string, id: string, userId: string) =>
  localStorage.setItem(DEVICE_KEY, JSON.stringify({ endpoint, id, userId }));

export const forgetDevice = () => localStorage.removeItem(DEVICE_KEY);

function savedDevice(): SavedDevice | null {
  try {
    return JSON.parse(localStorage.getItem(DEVICE_KEY) ?? 'null') as SavedDevice | null;
  } catch {
    return null;
  }
}

export const ownsSubscription = (
  saved: SavedDevice | null,
  endpoint: string,
  userId: string,
): boolean => !!saved?.id && saved.endpoint === endpoint && saved.userId === userId;

// Push is opt-in per person: a subscription left by someone else on this browser is dropped.
export async function keepOwnSubscription(userId: string): Promise<boolean> {
  const registration = await navigator.serviceWorker.getRegistration('/');
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return false;
  if (ownsSubscription(savedDevice(), subscription.endpoint, userId)) return true;
  await subscription.unsubscribe();
  forgetDevice();
  return false;
}

export const deviceIdFor = (endpoint: string): string | null => {
  const saved = savedDevice();
  return saved?.endpoint === endpoint ? (saved.id ?? null) : null;
};

export const storedDeviceId = (): string | null => savedDevice()?.id ?? null;
