// Supabase access layer for gallery works, split by responsibility:
// client.ts (this file: the structural client type), load.ts (reading),
// mutations.ts (save, reorder, delete), files.ts (Storage uploads and cleanup).
// Extracted from App.tsx.
//
// The client is passed as an argument and typed structurally as GalleryClient only:
// the real SupabaseClient satisfies this type, while tests pass
// a fake client (see fakeClient.ts), as already done for
// probeFilesExist in data/works/storageCleanup.ts. Do not import supabaseClient here:
// this module does not know where the client came from or whether the app is in DEMO mode
// (useWorks decides that: when supabase === null, it displays DEMO).
//
// Use explicit extensions (.ts/.tsx) for imports throughout src: one consistent style.
// Minimal structural type: only the methods actually called below.
// supabase-js Postgrest builders are thenable, so queries are typed
// as PromiseLike rather than Promise, allowing both the real and fake clients.
// upload takes `file: unknown`: the real supabase-js signature (FileBody) is not checked against
// it, because the real client is cast to GalleryClient once, in data/supabase/supabaseClient.ts.
export type DbResult<T> = { data: T | null; error: { message: string } | null };
interface GalleryQuery extends PromiseLike<DbResult<unknown>> {
  select: (columns: string) => GalleryQuery;
  order: (column: string, opts: { ascending: boolean }) => GalleryQuery;
  range: (from: number, to: number) => GalleryQuery;
  eq: (column: string, value: unknown) => GalleryQuery;
  in: (column: string, values: unknown[]) => GalleryQuery;
  maybeSingle: () => PromiseLike<DbResult<unknown>>;
}
interface GalleryTableBuilder {
  select: (columns: string) => GalleryQuery;
  update: (values: Record<string, unknown>) => GalleryQuery;
  delete: () => GalleryQuery;
  upsert: (rows: unknown[], opts?: { onConflict: string }) => PromiseLike<DbResult<unknown>>;
}
interface GalleryStorageBucket {
  upload: (path: string, file: unknown) => PromiseLike<{ error: { message: string } | null }>;
  remove: (paths: string[]) => PromiseLike<{ error: { message: string } | null }>;
  getPublicUrl: (path: string) => { data: { publicUrl: string } };
  list: (
    path: string,
    opts: { limit: number; search: string },
  ) => PromiseLike<{ data: Array<{ name: string }> | null; error: unknown }>;
}
export interface GalleryClient {
  from: (table: string) => GalleryTableBuilder;
  rpc: (
    fn: string,
    args: Record<string, unknown>,
  ) => PromiseLike<{ error: { message: string } | null }>;
  storage: { from: (bucket: string) => GalleryStorageBucket };
  auth?: { getSession: () => PromiseLike<{ data: { session: unknown } }> };
}
