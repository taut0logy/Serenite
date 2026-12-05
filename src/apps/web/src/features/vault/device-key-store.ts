import type { Bytes } from '@serenite/crypto';
import { deviceKeyIsCurrent } from './device-key-policy';

const DB = 'serenite-vault';
const STORE = 'device-keys';

interface Entry {
  key: CryptoKey;
  iv: Bytes;
  blob: Bytes;
  version: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onerror = () => reject(request.error ?? new Error('indexedDB open failed'));
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
  });
}

async function run<T>(
  mode: IDBTransactionMode,
  use: (s: IDBObjectStore) => IDBRequest,
): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    let tx: IDBTransaction;
    let request: IDBRequest;
    try {
      tx = db.transaction(STORE, mode);
      request = use(tx.objectStore(STORE));
    } catch (error) {
      db.close();
      return reject(error instanceof Error ? error : new Error('indexedDB transaction failed'));
    }
    tx.oncomplete = () => {
      db.close();
      resolve(request.result as T);
    };
    tx.onabort = tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('indexedDB transaction failed'));
    };
  });
}

export async function saveDeviceKey(
  userId: string,
  masterKey: Bytes,
  version: number,
): Promise<void> {
  try {
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
      'encrypt',
      'decrypt',
    ]);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const blob = new Uint8Array(
      await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, masterKey),
    );
    await run('readwrite', (s) => s.put({ key, iv, blob, version } satisfies Entry, userId));
  } catch {
    // remembering the key is a convenience; the saved vault must not fail because of it
  }
}

export async function loadDeviceKey(userId: string, version: number): Promise<Bytes | null> {
  try {
    const entry = await run<Entry | undefined>('readonly', (s) => s.get(userId));
    if (!entry) return null;
    if (!deviceKeyIsCurrent(entry.version, version)) {
      await clearDeviceKey(userId);
      return null;
    }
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
  run('readwrite', (s) => s.delete(userId)).then(
    () => undefined,
    () => undefined,
  );

export function clearAllDeviceKeys(): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error('indexedDB delete failed'));
    // Another tab still holds a connection: report it, the delete finishes once it closes.
    request.onblocked = () => reject(new Error('indexedDB delete blocked'));
  });
}
