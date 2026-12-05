import type { Bytes } from './crypto';
const DB = 'serenite-vault';
const STORE = 'device-keys';

interface Entry {
  key: CryptoKey;
  iv: Bytes;
  blob: Bytes;
}

function store<T>(mode: IDBTransactionMode, use: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error ?? new Error('indexedDB open failed'));
    open.onsuccess = () => {
      const request = use(open.result.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('indexedDB request failed'));
    };
  });
}

export async function saveDeviceKey(userId: string, dataKey: Bytes): Promise<void> {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const blob = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, dataKey));
  await store('readwrite', (s) => s.put({ key, iv, blob } satisfies Entry, userId));
}

export async function loadDeviceKey(userId: string): Promise<Bytes | null> {
  try {
    const entry = await store<Entry | undefined>(
      'readonly',
      (s) => s.get(userId) as IDBRequest<Entry | undefined>,
    );
    if (!entry) return null;
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: entry.iv },
      entry.key,
      entry.blob,
    );
    return new Uint8Array(plain);
  } catch {
    return null;
  }
}

export const clearDeviceKey = (userId: string) =>
  store('readwrite', (s) => s.delete(userId)).catch(() => undefined);

export const clearAllDeviceKeys = () =>
  new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase(DB);
    request.onsuccess = request.onerror = request.onblocked = () => resolve();
  });
