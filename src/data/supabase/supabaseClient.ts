import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { GalleryClient } from '@/data/works/api/client.ts';
import { unsafeCast } from '@/data/supabase/cast.ts';

// import.meta.env exists only under Vite; it is unavailable in Node (npm test), causing the same
// import-time TypeError as in turnstile.ts. Use a typeof guard (see turnstile.ts):
// Vite statically injects the env object during build; under Node it is undefined.
const url =
  typeof import.meta.env === 'object'
    ? (import.meta.env.VITE_SUPABASE_URL as string | undefined)
    : undefined;
const key =
  typeof import.meta.env === 'object'
    ? (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)
    : undefined;

// null when .env is missing - the app runs in DEMO mode then.
// NEVER call supabase.auth / supabase.from without a null check (that was the blank-page crash).
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;
export const isSupabaseConfigured = supabase !== null;

// One cast at the boundary: checking SupabaseClient -> GalleryClient assignment
// on every call into data/works/api makes tsc fail with TS2589 (deep recursion
// in Postgrest generic types). Cast once here; hooks then call
// the api modules through gallery, with no compatibility checks at each call.
// gallery === null exactly when supabase === null (DEMO mode).
export const gallery: GalleryClient | null = unsafeCast<GalleryClient | null>(supabase);
