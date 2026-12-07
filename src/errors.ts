// Единый способ сообщать об ошибках.
// Было: разбросанные console.error/console.warn и alert(...) по хукам и api.
// reportError — лог для разработчика (ошибки).
// reportWarning — лог для разработчика (предупреждения, не ошибки).
// notifyUser — сообщение пользователю (раньше alert напрямую).
// errorMessage — безопасное извлечение текста из catch-переменной (было: err as Error).
// httpStatusOf — код HTTP-ответа из ошибки Supabase Functions
// (было: err as { context?: { status?: number } }) — через рантайм-сужаение, без каста.
// В тестах (Node) window.alert нет — notifyUser молча ничего не делает.
export function reportError(error: unknown, context?: string): void {
  if (context) console.error(`[AZart] ${context}:`, error);
  else console.error('[AZart] error:', error);
}

export function reportWarning(message: string, detail?: unknown): void {
  if (detail === undefined) console.warn(`[AZart] ${message}`);
  else console.warn(`[AZart] ${message}`, detail);
}

export function notifyUser(message: string): void {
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
