export type PendingStore = {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
};

// This is the only module that accesses localStorage directly.
// Accessing localStorage in Safari private mode throws an exception,
// so the localStorage try/catch lives HERE and ONLY HERE; the rest of the code
// uses only safeGetItem/safeSetItem/safeRemoveItem
// and never catches localStorage exceptions itself.
export function getLocalStorage(): PendingStore | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
export function safeGetItem(
  key: string,
  store: PendingStore | null = getLocalStorage(),
): string | null {
  if (!store) return null;
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
}
export function safeSetItem(
  key: string,
  value: string,
  store: PendingStore | null = getLocalStorage(),
): void {
  if (!store) return;
  try {
    store.setItem(key, value);
  } catch {
    /* localStorage is unavailable — the write is lost, but the app continues running */
  }
}
export function safeRemoveItem(key: string, store: PendingStore | null = getLocalStorage()): void {
  if (!store) return;
  try {
    store.removeItem(key);
  } catch {
    // removeItem failed (Safari private mode, quota): the queue key
    // remains, and the next flush will retry deleting the same files —
    // remove() on missing keys is harmless, and the queue itself is best-effort.
  }
}
