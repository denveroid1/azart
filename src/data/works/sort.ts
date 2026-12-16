import type { Work } from '@/shared/core/types.ts';

// Pure sorting helpers - no Supabase, no React. Covered by sort.test.ts
export function sortedByOrder(works: Work[]): Work[] {
  return [...(works || [])].sort(
    (a, b) => (b.sort_order || 0) - (a.sort_order || 0) || String(a.id).localeCompare(String(b.id)),
  );
}
export function renumberOrder(works: Work[]): Work[] {
  // Clean sequential sort_order by current visual order (desc, step 10).
  // Fixes equal sort_order (e.g. 0 from manual SQL rows) where a swap changed nothing,
  // and keeps the numbers tidy after many moves.
  const sorted = sortedByOrder(works);
  const n = sorted.length;
  const orderOf = new Map(sorted.map((w, i) => [String(w.id), (n - i) * 10]));
  return works.map((w) => ({ ...w, sort_order: orderOf.get(String(w.id)) ?? w.sort_order ?? 0 }));
}
export function swapOrder(works: Work[], idA: string | number, idB: string | number): Work[] {
  const a = works.find((w) => String(w.id) === String(idA));
  const b = works.find((w) => String(w.id) === String(idB));
  if (!a || !b || a.id === b.id) return works;

  if ((a.sort_order ?? 0) === (b.sort_order ?? 0)) {
    // Equal values (e.g. manual SQL rows with sort_order = 0): a plain value swap
    // is a no-op, so renumber first, then swap the fresh distinct values.
    const renumbered = renumberOrder(works);
    const a2 = renumbered.find((w) => String(w.id) === String(a.id));
    const b2 = renumbered.find((w) => String(w.id) === String(b.id));
    if (!a2 || !b2) return works;
    return renumbered.map((w) => {
      if (String(w.id) === String(a2.id)) return { ...w, sort_order: b2.sort_order };
      if (String(w.id) === String(b2.id)) return { ...w, sort_order: a2.sort_order };
      return w;
    });
  }
  return works.map((w) => {
    if (String(w.id) === String(a.id)) return { ...w, sort_order: b.sort_order };
    if (String(w.id) === String(b.id)) return { ...w, sort_order: a.sort_order };
    return w;
  });
}
export function moveItem(
  works: Work[],
  id: string | number,
  dir: number,
  withinCategory = false,
): Work[] {
  // dir: -1 = up (earlier in sorted list), +1 = down
  const target = works.find((w) => String(w.id) === String(id));
  const scope = withinCategory ? works.filter((w) => w.category === target?.category) : works;
  const list = sortedByOrder(scope);
  const idx = list.findIndex((w) => String(w.id) === String(id));
  if (idx < 0) return works;
  const swap = list[idx + dir];
  if (!swap) return works;
  return swapOrder(works, id, swap.id);
}

// Rebuilds the visual order from a list of ids (first id = top of the list) and renumbers
// sort_order by POSITION in that list. renumberOrder cannot do this: it sorts by the
// sort_order the objects already carry, so objects holding unconfirmed values (for example
// after a failed save) would keep the wrong order instead of being rolled back.
// Works missing from `ids` (for example added after the last load) go after the listed ones,
// keeping their current relative order. Unknown and duplicate ids are ignored.
export function restoreOrder(works: Work[], ids: Array<string | number>): Work[] {
  const byId = new Map(works.map((w) => [String(w.id), w]));
  const seen = new Set<string>();
  const listed: Work[] = [];
  for (const id of ids) {
    const key = String(id);
    const w = byId.get(key);
    if (w && !seen.has(key)) {
      seen.add(key);
      listed.push(w);
    }
  }
  const rest = sortedByOrder(works.filter((w) => !seen.has(String(w.id))));
  const ordered = [...listed, ...rest];
  const n = ordered.length;
  const orderOf = new Map(ordered.map((w, i) => [String(w.id), (n - i) * 10]));
  return works.map((w) => ({ ...w, sort_order: orderOf.get(String(w.id)) ?? w.sort_order ?? 0 }));
}
