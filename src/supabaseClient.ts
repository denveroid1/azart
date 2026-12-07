import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { GalleryClient } from './galleryApi.ts';
import { unsafeCast } from './cast.ts';

// import.meta.env есть только под Vite; под Node (npm test) его нет — тот же
// TypeError при импорте, что был в turnstile.ts. typeof-гвард (см. turnstile.ts):
// Vite при сборке статически подставляет объект env, под Node — undefined.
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

// Один каст на границе: проверка присваивания SupabaseClient -> GalleryClient
// на каждом вызове galleryApi доводит tsc до TS2589 (глубокая рекурсия
// generic-типов Postgrest). Кастуем один раз здесь, дальше хуки вызывают
// galleryApi уже через gallery — на вызовах проверки совместимости нет.
// gallery === null ровно тогда, когда supabase === null (DEMO-режим).
export const gallery: GalleryClient | null = unsafeCast<GalleryClient | null>(supabase);
