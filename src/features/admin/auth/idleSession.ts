// Persisted idle-session helpers for the admin panel.
// Keeping lastActivity in localStorage (instead of tab-only memory) ensures the
// configured inactivity timeout still triggers after closing the browser or
// restarting the computer, even while Supabase keeps a refresh_token stored.
import { ADMIN_LAST_ACTIVITY_STORAGE_KEY } from '@/shared/core/config.ts';
import {
  getLocalStorage,
  safeGetItem,
  safeRemoveItem,
  safeSetItem,
  type PendingStore,
} from '@/shared/lib/localStorage.ts';

export const IDLE_PERSIST_THROTTLE_MS = 5000;

export function readLastActivity(store: PendingStore | null = getLocalStorage()): number | null {
  const raw = safeGetItem(ADMIN_LAST_ACTIVITY_STORAGE_KEY, store);
  if (!raw) return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return parsed;
}

export function writeLastActivity(
  nowMs: number,
  store: PendingStore | null = getLocalStorage(),
): void {
  if (!Number.isFinite(nowMs) || nowMs <= 0) return;
  safeSetItem(ADMIN_LAST_ACTIVITY_STORAGE_KEY, String(Math.floor(nowMs)), store);
}

export function clearLastActivity(store: PendingStore | null = getLocalStorage()): void {
  safeRemoveItem(ADMIN_LAST_ACTIVITY_STORAGE_KEY, store);
}

export function isIdleExpired(
  lastActivityMs: number | null,
  nowMs: number,
  timeoutMinutes: number,
): boolean {
  if (!(timeoutMinutes > 0) || lastActivityMs === null) return false;
  return nowMs - lastActivityMs >= timeoutMinutes * 60_000;
}

export function remainingIdleMs(
  lastActivityMs: number,
  nowMs: number,
  timeoutMinutes: number,
): number {
  if (!(timeoutMinutes > 0)) return 0;
  return Math.max(0, timeoutMinutes * 60_000 - Math.max(0, nowMs - lastActivityMs));
}
