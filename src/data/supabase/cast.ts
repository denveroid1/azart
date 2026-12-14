// The only place in the application that uses an unsafe cast.
// Supabase boundary: supabase-js returns untyped data (unknown),
// while our types are Work/WorkImage/OrderRequest. A cast is unavoidable, but it
// must exist in exactly one place, with a searchable name —
// not scattered across modules. There are no conversions to any anywhere in the code.
// If a cast seems necessary elsewhere, first check whether the value can be
// narrowed with a runtime check (Array.isArray / 'key' in obj).
export function unsafeCast<T>(value: unknown): T {
  return value as T;
}
