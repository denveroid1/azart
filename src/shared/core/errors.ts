// Unified error-reporting utilities.
// Previously, console.error/console.warn and alert(...) were scattered across hooks and APIs.
// reportError — developer log for errors.
// reportWarning — developer log for warnings, not errors.
// notifyUser — message for the user (displayed by ToastHost when mounted; falls back to window.alert).
// errorMessage — safely extract text from a catch variable (previously: err as Error).
// httpStatusOf — HTTP response code from a Supabase Functions error
// (previously: err as { context?: { status?: number } }), using runtime narrowing instead of a cast.
// In Node tests, no ToastHost is mounted and window.alert is unavailable, so notifyUser does nothing.
type NotifyListener = (message: string) => void;
const notifyListeners = new Set<NotifyListener>();

export function subscribeNotifications(listener: NotifyListener): () => void {
  notifyListeners.add(listener);
  return () => {
    notifyListeners.delete(listener);
  };
}

export function reportError(error: unknown, context?: string): void {
  if (context) console.error(`[AZart] ${context}:`, error);
  else console.error('[AZart] error:', error);
}

export function reportWarning(message: string, detail?: unknown): void {
  if (detail === undefined) console.warn(`[AZart] ${message}`);
  else console.warn(`[AZart] ${message}`, detail);
}

export function notifyUser(message: string): void {
  if (notifyListeners.size > 0) {
    for (const listener of notifyListeners) listener(message);
    return;
  }
  if (typeof window !== 'undefined' && typeof window.alert === 'function') window.alert(message);
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export function httpStatusOf(err: unknown): number | undefined {
  if (typeof err !== 'object' || err === null) return undefined;
  if (!('context' in err)) return undefined;
  const context = err.context;
  if (typeof context !== 'object' || context === null) return undefined;
  if (!('status' in context)) return undefined;
  return typeof context.status === 'number' ? context.status : undefined;
}
