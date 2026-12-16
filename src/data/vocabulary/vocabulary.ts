// Tag/style vocabulary: reading and writing the work_attributes table.
// The vocabulary lives in the database, not in code: renaming an entry changes
// only its labels, and works and filters reference the immutable key.
// Every function takes GalleryClient (see data/works/api/client.ts):
// the app passes the real client, tests pass the fake (see vocabulary.test.ts).
import { slugifyTitle } from '@/shared/lib/slug.ts';
import { unsafeCast } from '@/data/supabase/cast.ts';
import type { WorkAttribute, WorkAttributeKind } from '@/shared/core/types.ts';
import type { GalleryClient } from '@/data/works/api/client.ts';
import { loadAllPages } from '@/data/works/api/load.ts';
import { reportError } from '@/shared/core/errors.ts';

const VOCABULARY_COLUMNS = 'id,kind,key,label_ru,label_en,sort_order,is_active,created_at';

// All vocabulary rows, ordered by kind, then by sort_order within the kind.
export async function loadVocabulary(
  client: GalleryClient,
): Promise<{ entries: WorkAttribute[]; error: string | null }> {
  const { rows, error } = await loadAllPages<WorkAttribute>((from, to) =>
    client
      .from('work_attributes')
      .select(VOCABULARY_COLUMNS)
      .order('kind', { ascending: true })
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to),
  );
  if (error) reportError(error, 'loadVocabulary');
  return { entries: rows, error };
}

// Key for a new entry: slug of the English label (the Russian label,
// transliterated, when English is empty). Keys are immutable, so a taken slug
// gets a numeric suffix instead of reusing the key.
export function vocabularyKeyFor(labelRu: string, labelEn: string, taken: Set<string>): string {
  const base = slugifyTitle(labelEn.trim() || labelRu.trim()) || 'entry';
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(base + '-' + n)) n++;
  return base + '-' + n;
}

// Insert a new entry (or replace the entry with the same kind+key: (kind, key)
// is the conflict target, so re-adding a key cannot create a duplicate row,
// while the same slug may exist once as a style and once as a tag).
export async function upsertVocabularyEntry(
  client: GalleryClient,
  entry: Omit<WorkAttribute, 'id' | 'created_at'> & { id?: string },
): Promise<{ error: string | null }> {
  const { error } = await client
    .from('work_attributes')
    .upsert([{ ...entry }], { onConflict: 'kind,key' });
  if (error) {
    reportError(error, 'upsertVocabularyEntry');
    return { error: error.message };
  }
  return { error: null };
}

// Rename an entry (labels only — the key never changes), toggle it, or reorder it.
export async function updateVocabularyEntry(
  client: GalleryClient,
  id: string,
  patch: Partial<Pick<WorkAttribute, 'label_ru' | 'label_en' | 'is_active' | 'sort_order'>>,
): Promise<{ error: string | null }> {
  const { error } = await client.from('work_attributes').update(patch).eq('id', id);
  if (error) {
    reportError(error, 'updateVocabularyEntry');
    return { error: error.message };
  }
  return { error: null };
}

// Delete an entry. Works reference vocabulary keys (gallery.style_key / tag_keys),
// so the key is stripped from every work FIRST (strip_work_attribute RPC):
// if stripping fails, the entry stays, and no work keeps a reference to a deleted key.
// If the entry is already gone, there is nothing to strip or delete.
export async function deleteVocabularyEntry(
  client: GalleryClient,
  id: string,
): Promise<{ error: string | null }> {
  const { data, error: loadError } = await client
    .from('work_attributes')
    .select('kind,key')
    .eq('id', id)
    .maybeSingle();
  if (loadError) {
    reportError(loadError, 'deleteVocabularyEntry');
    return { error: loadError.message };
  }
  const entry = unsafeCast<{ kind: WorkAttributeKind; key: string } | null>(data);
  if (!entry) return { error: null };
  const { error: stripError } = await client.rpc('strip_work_attribute', {
    p_kind: entry.kind,
    p_key: entry.key,
  });
  if (stripError) {
    reportError(stripError, 'deleteVocabularyEntry');
    return { error: stripError.message };
  }
  const { error } = await client.from('work_attributes').delete().eq('id', id);
  if (error) {
    reportError(error, 'deleteVocabularyEntry');
    return { error: error.message };
  }
  return { error: null };
}
