// Lightweight public data layer — keeps @supabase/supabase-js (~60 kB gzip) out of the main chunk.
// Public gallery/vocabulary reads and send-order-email use native fetch() directly;
// the full Supabase client (auth, storage, admin mutations) is dynamically imported only
// when /admin opens or when an existing admin session is stored in localStorage.
import type { DbResult, GalleryClient } from '@/data/works/api/client.ts';

const REQUEST_TIMEOUT_MS = 15_000;

const url =
  typeof import.meta.env === 'object'
    ? ((import.meta.env.VITE_SUPABASE_URL as string | undefined) || '').trim().replace(/\/+$/, '')
    : '';
const key =
  typeof import.meta.env === 'object'
    ? ((import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || '').trim()
    : '';

export const isSupabaseConfigured = Boolean(url && key);

type FullSupabaseModule = typeof import('@/data/supabase/supabaseClient.ts');

let loadedModule: FullSupabaseModule | null = null;
let loadPromise: Promise<FullSupabaseModule> | null = null;

export function getLoadedSupabaseSync(): FullSupabaseModule | null {
  return loadedModule;
}

export function loadFullSupabase(): Promise<FullSupabaseModule> {
  if (loadedModule) return Promise.resolve(loadedModule);
  if (!loadPromise) {
    loadPromise = import('@/data/supabase/supabaseClient.ts')
      .then((mod) => {
        loadedModule = mod;
        return mod;
      })
      .catch((error: unknown) => {
        loadPromise = null;
        throw error;
      });
  }
  return loadPromise;
}

export function hasStoredSupabaseSession(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const store = window.localStorage;
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k && k.startsWith('sb-') && k.endsWith('-auth-token')) return true;
    }
  } catch {
    return false;
  }
  return false;
}

function timeoutSignal(ms: number): AbortSignal | undefined {
  return typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
    ? AbortSignal.timeout(ms)
    : undefined;
}

interface ReadQuery extends PromiseLike<DbResult<unknown>> {
  select: (columns: string) => ReadQuery;
  order: (column: string, opts: { ascending: boolean }) => ReadQuery;
  range: (from: number, to: number) => ReadQuery;
  eq: (column: string, value: unknown) => ReadQuery;
  in: (column: string, values: unknown[]) => ReadQuery;
  maybeSingle: () => PromiseLike<DbResult<unknown>>;
}

function createAdminRequiredQuery(): ReadQuery {
  const reject = (): Promise<DbResult<unknown>> =>
    Promise.resolve({ data: null, error: { message: 'Admin client required' } });
  const query: ReadQuery = {
    select: () => query,
    order: () => query,
    range: () => query,
    eq: () => query,
    in: () => query,
    maybeSingle: reject,
    then: (onfulfilled, onrejected) => reject().then(onfulfilled, onrejected),
  };
  return query;
}

function createPublicReadQuery(
  baseUrl: string,
  anonKey: string,
  table: string,
  columns: string,
  fetchImpl: typeof fetch,
): ReadQuery {
  const orders: string[] = [];
  const filters: Array<[string, string]> = [];
  let offsetVal: number | null = null;
  let limitVal: number | null = null;
  let isSingle = false;

  const execute = async (): Promise<DbResult<unknown>> => {
    const params = new URLSearchParams();
    params.set('select', columns);
    for (const [col, expr] of filters) params.append(col, expr);
    if (orders.length > 0) params.set('order', orders.join(','));
    if (offsetVal !== null) params.set('offset', String(offsetVal));
    if (limitVal !== null) params.set('limit', String(limitVal));
    else if (isSingle) params.set('limit', '1');

    const res = await fetchImpl(
      `${baseUrl}/rest/v1/${encodeURIComponent(table)}?${params.toString()}`,
      {
        method: 'GET',
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
        },
        signal: timeoutSignal(REQUEST_TIMEOUT_MS),
      },
    );
    const text = await res.text();
    let payload: unknown = null;
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = null;
      }
    }
    if (!res.ok) {
      const rec =
        typeof payload === 'object' && payload !== null
          ? (payload as Record<string, unknown>)
          : null;
      const message =
        (rec && typeof rec.message === 'string' && rec.message) ||
        (rec && typeof rec.error === 'string' && rec.error) ||
        `HTTP ${res.status}`;
      return { data: null, error: { message } };
    }
    if (isSingle) {
      const first = Array.isArray(payload) ? (payload[0] ?? null) : payload;
      return { data: first, error: null };
    }
    return { data: payload, error: null };
  };

  const query: ReadQuery = {
    select(nextCols: string) {
      columns = nextCols;
      return query;
    },
    order(column: string, opts: { ascending: boolean }) {
      orders.push(`${column}.${opts.ascending ? 'asc' : 'desc'}`);
      return query;
    },
    range(from: number, to: number) {
      offsetVal = from;
      limitVal = Math.max(0, to - from + 1);
      return query;
    },
    eq(column: string, value: unknown) {
      filters.push([column, `eq.${String(value)}`]);
      return query;
    },
    in(column: string, values: unknown[]) {
      filters.push([column, `in.(${values.map((v) => String(v)).join(',')})`]);
      return query;
    },
    maybeSingle() {
      isSingle = true;
      return execute();
    },
    then<TResult1 = DbResult<unknown>, TResult2 = never>(
      onfulfilled?: ((value: DbResult<unknown>) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
    ): Promise<TResult1 | TResult2> {
      return execute().then(onfulfilled, onrejected);
    },
  };

  return query;
}

const adminRequired = async (): Promise<DbResult<unknown>> => ({
  data: null,
  error: { message: 'Admin client required' },
});

export function createPublicGallery(
  baseUrl: string,
  anonKey: string,
  fetchImpl: typeof fetch = fetch,
): GalleryClient {
  const cleanUrl = baseUrl.replace(/\/+$/, '');
  return {
    from(table: string) {
      return {
        select(columns: string) {
          return createPublicReadQuery(cleanUrl, anonKey, table, columns, fetchImpl);
        },
        update: createAdminRequiredQuery,
        delete: createAdminRequiredQuery,
        upsert: adminRequired,
      };
    },
    rpc: async () => ({ error: { message: 'Admin client required' } }),
    storage: {
      from() {
        return {
          upload: async () => ({ error: { message: 'Admin client required' } }),
          remove: async () => ({ error: { message: 'Admin client required' } }),
          getPublicUrl: (path: string) => ({
            data: { publicUrl: `${cleanUrl}/storage/v1/object/public/paintings/${path}` },
          }),
          list: async () => ({ data: null, error: { message: 'Admin client required' } }),
        };
      },
    },
  };
}

export const publicGallery: GalleryClient | null = isSupabaseConfigured
  ? createPublicGallery(url, key)
  : null;

export async function invokePublicFunctionWith(
  baseUrl: string,
  anonKey: string,
  name: string,
  opts: { body: Record<string, unknown> },
  fetchImpl: typeof fetch = fetch,
): Promise<{ data: unknown; error: unknown }> {
  const cleanUrl = baseUrl.replace(/\/+$/, '');
  const res = await fetchImpl(`${cleanUrl}/functions/v1/${encodeURIComponent(name)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
    },
    body: JSON.stringify(opts.body),
    signal: timeoutSignal(REQUEST_TIMEOUT_MS),
  });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const rec =
      typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : null;
    const msg =
      (rec && typeof rec.error === 'string' && rec.error) ||
      `Edge Function returned HTTP ${res.status}`;
    const err = new Error(msg);
    Object.assign(err, { context: res });
    return { data: null, error: err };
  }
  return { data, error: null };
}

export function invokePublicFunction(
  name: string,
  opts: { body: Record<string, unknown> },
): Promise<{ data: unknown; error: unknown }> {
  if (!isSupabaseConfigured) {
    return Promise.resolve({ data: null, error: new Error('Supabase is not configured') });
  }
  return invokePublicFunctionWith(url, key, name, opts);
}
