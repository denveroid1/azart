// Tag/style vocabulary state for the admin Settings tab.
// The vocabulary is admin-only: it is NOT loaded with the gallery (useWorks)
// and is NOT available on public pages. The Settings tab mounts the hook, so the
// vocabulary loads only when an admin opens the Settings tab.
// In DEMO mode (Supabase not configured) the vocabulary is unavailable:
// demo is true and the section shows vocabularyDemo instead of the lists.
import { useCallback, useEffect, useState } from 'react';
import { isSupabaseConfigured, loadFullSupabase } from '@/data/supabase/publicClient.ts';
import type { WorkAttribute, WorkAttributeKind } from '@/shared/core/types.ts';
import {
  loadVocabulary,
  upsertVocabularyEntry,
  updateVocabularyEntry,
  deleteVocabularyEntry,
  vocabularyKeyFor,
} from '@/data/vocabulary/vocabulary.ts';

export function useVocabulary({
  enabled = true,
  onChanged,
}: {
  enabled?: boolean;
  onChanged?: () => void;
} = {}) {
  const [entries, setEntries] = useState<WorkAttribute[]>([]);
  const [vocabularyLoading, setVocabularyLoading] = useState(false);
  const [vocabularyError, setVocabularyError] = useState<string | null>(null);
  const [vocabularyBusy, setVocabularyBusy] = useState(false);
  const demo = !isSupabaseConfigured;

  const reload = useCallback(async () => {
    if (demo) return;
    const { gallery } = await loadFullSupabase();
    if (!gallery) return;
    setVocabularyLoading(true);
    const res = await loadVocabulary(gallery);
    setVocabularyLoading(false);
    if (res.error) {
      setVocabularyError(res.error);
      return;
    }
    setVocabularyError(null);
    setEntries(res.entries);
  }, [demo]);

  useEffect(() => {
    if (enabled) void reload();
  }, [enabled, reload]);

  async function addEntry(
    kind: WorkAttributeKind,
    labelRu: string,
    labelEn: string,
  ): Promise<boolean> {
    if (demo) return false;
    const { gallery } = await loadFullSupabase();
    if (!gallery) return false;
    const key = vocabularyKeyFor(labelRu, labelEn, new Set(entries.map((e) => e.key)));
    const maxOrder = entries.reduce((order, e) => Math.max(order, e.sort_order ?? 0), 0);
    setVocabularyBusy(true);
    const { error } = await upsertVocabularyEntry(gallery, {
      kind,
      key,
      label_ru: labelRu.trim(),
      label_en: labelEn.trim() || labelRu.trim(),
      sort_order: maxOrder + 10,
      is_active: true,
    });
    setVocabularyBusy(false);
    if (error) {
      setVocabularyError(error);
      return false;
    }
    await reload();
    onChanged?.();
    return true;
  }

  async function updateEntry(
    id: string,
    patch: { label_ru: string; label_en: string; is_active: boolean },
  ): Promise<boolean> {
    if (demo) return false;
    const { gallery } = await loadFullSupabase();
    if (!gallery) return false;
    setVocabularyBusy(true);
    const { error } = await updateVocabularyEntry(gallery, id, patch);
    setVocabularyBusy(false);
    if (error) {
      setVocabularyError(error);
      return false;
    }
    await reload();
    onChanged?.();
    return true;
  }

  async function deleteEntry(id: string): Promise<boolean> {
    if (demo) return false;
    const { gallery } = await loadFullSupabase();
    if (!gallery) return false;
    setVocabularyBusy(true);
    const { error } = await deleteVocabularyEntry(gallery, id);
    setVocabularyBusy(false);
    if (error) {
      setVocabularyError(error);
      return false;
    }
    await reload();
    // Deletion stripped the key from works: reload them (and the public
    // vocabulary) so nothing keeps the deleted key.
    onChanged?.();
    return true;
  }

  async function deleteEntries(ids: string[]): Promise<{ deleted: number; failed: number }> {
    if (demo || ids.length === 0) return { deleted: 0, failed: 0 };
    const { gallery } = await loadFullSupabase();
    if (!gallery) return { deleted: 0, failed: 0 };
    setVocabularyBusy(true);
    setVocabularyError(null);
    let deleted = 0;
    let failed = 0;
    for (const id of ids) {
      const { error } = await deleteVocabularyEntry(gallery, id);
      if (error) {
        failed += 1;
        setVocabularyError(error);
      } else {
        deleted += 1;
      }
    }
    setVocabularyBusy(false);
    await reload();
    if (deleted > 0) onChanged?.();
    return { deleted, failed };
  }

  async function moveEntry(id: string, dir: -1 | 1): Promise<boolean> {
    if (demo) return false;
    const { gallery } = await loadFullSupabase();
    if (!gallery) return false;
    const entry = entries.find((e) => String(e.id) === String(id));
    if (!entry) return false;
    const siblings = entries
      .filter((e) => e.kind === entry.kind)
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    const index = siblings.findIndex((e) => String(e.id) === String(id));
    const neighbor = siblings[index + dir];
    if (index < 0 || !neighbor) return false;
    setVocabularyBusy(true);
    const first = await updateVocabularyEntry(gallery, String(entry.id), {
      sort_order: neighbor.sort_order ?? 0,
    });
    const second = first.error
      ? first
      : await updateVocabularyEntry(gallery, String(neighbor.id), {
          sort_order: entry.sort_order ?? 0,
        });
    setVocabularyBusy(false);
    if (first.error || second.error) {
      setVocabularyError(first.error || second.error);
      await reload();
      return false;
    }
    await reload();
    onChanged?.();
    return true;
  }

  // Drag-and-drop reorder, like works: dropping a row onto another row of
  // the same kind swaps their sort_order values.
  async function dropEntry(draggedId: string, targetId: string): Promise<boolean> {
    if (demo || draggedId === targetId) return false;
    const { gallery } = await loadFullSupabase();
    if (!gallery) return false;
    const dragged = entries.find((e) => String(e.id) === String(draggedId));
    const target = entries.find((e) => String(e.id) === String(targetId));
    if (!dragged || !target || dragged.kind !== target.kind) return false;
    setVocabularyBusy(true);
    const first = await updateVocabularyEntry(gallery, String(dragged.id), {
      sort_order: target.sort_order ?? 0,
    });
    const second = first.error
      ? first
      : await updateVocabularyEntry(gallery, String(target.id), {
          sort_order: dragged.sort_order ?? 0,
        });
    setVocabularyBusy(false);
    if (first.error || second.error) {
      setVocabularyError(first.error || second.error);
      await reload();
      return false;
    }
    await reload();
    onChanged?.();
    return true;
  }

  return {
    entries,
    vocabularyLoading,
    vocabularyError,
    vocabularyBusy,
    demo,
    addEntry,
    updateEntry,
    deleteEntry,
    deleteEntries,
    moveEntry,
    dropEntry,
  };
}

export type VocabularyState = ReturnType<typeof useVocabulary>;
