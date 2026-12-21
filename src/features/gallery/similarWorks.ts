import type { Work } from '@/shared/core/types.ts';
import { sortedByOrder } from '@/data/works/sort.ts';

export const SOLD_ALTERNATIVES_LIMIT = 3;

export const SIMILARITY_WEIGHTS = {
  sharedTag: 3,
  sameStyle: 2,
  similarSize: 1,
} as const;

const SIMILAR_AREA_RATIO_MAX = 1.8;

type SimilarSource = Pick<
  Work,
  'id' | 'category' | 'status' | 'style_key' | 'tag_keys' | 'width_cm' | 'height_cm'
>;

function normalizedKey(raw?: string | null): string {
  return (raw || '').trim().toLowerCase();
}

function normalizedTagSet(keys?: readonly string[] | null): Set<string> {
  const set = new Set<string>();
  if (!keys) return set;
  for (const key of keys) {
    const clean = normalizedKey(key);
    if (clean) set.add(clean);
  }
  return set;
}

function surfaceArea(work: Pick<Work, 'width_cm' | 'height_cm'>): number | null {
  const w = work.width_cm;
  const h = work.height_cm;
  if (typeof w !== 'number' || typeof h !== 'number') return null;
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
  return w * h;
}

// Computes a deterministic similarity score between two works:
// +3 per shared tag, +2 for the same non-empty style, +1 for comparable surface area (<= 1.8x).
export function similarityScore(source: SimilarSource, candidate: SimilarSource): number {
  let score = 0;

  const sourceTags = normalizedTagSet(source.tag_keys);
  if (sourceTags.size > 0) {
    const candidateTags = normalizedTagSet(candidate.tag_keys);
    for (const tag of sourceTags) {
      if (candidateTags.has(tag)) score += SIMILARITY_WEIGHTS.sharedTag;
    }
  }

  const sourceStyle = normalizedKey(source.style_key);
  if (sourceStyle && sourceStyle === normalizedKey(candidate.style_key)) {
    score += SIMILARITY_WEIGHTS.sameStyle;
  }

  const a = surfaceArea(source);
  const b = surfaceArea(candidate);
  if (a !== null && b !== null) {
    const ratio = Math.max(a, b) / Math.min(a, b);
    if (ratio <= SIMILAR_AREA_RATIO_MAX) score += SIMILARITY_WEIGHTS.similarSize;
  }

  return score;
}

export interface SimilarWorksResult {
  items: Work[];
  // True when at least one recommended work matched by style or tag (score >= sameStyle).
  hasAttributeMatch: boolean;
}

// Suggest up to 3 available works from the same category when viewing a sold work,
// ranked by tag/style/size similarity and falling back to gallery order for ties and remaining slots.
export function pickSimilarAvailableWorks(
  work: SimilarSource,
  publicWorks: readonly Work[],
  limit = SOLD_ALTERNATIVES_LIMIT,
): SimilarWorksResult {
  if (work.status !== 'sold' || limit <= 0) {
    return { items: [], hasAttributeMatch: false };
  }

  const sameCategoryAvailable = sortedByOrder(
    publicWorks.filter(
      (candidate) =>
        candidate.category === work.category &&
        candidate.status === 'available' &&
        String(candidate.id) !== String(work.id),
    ),
  );

  // Array.prototype.sort is stable in ES2019+, so equal scores preserve sortedByOrder.
  const ranked = sameCategoryAvailable
    .map((candidate) => ({ candidate, score: similarityScore(work, candidate) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return {
    items: ranked.map((entry) => entry.candidate),
    hasAttributeMatch: ranked.some((entry) => entry.score >= SIMILARITY_WEIGHTS.sameStyle),
  };
}

// Convenience wrapper returning just the ordered work list.
export function pickAvailableFromSameCategory(
  work: SimilarSource,
  publicWorks: readonly Work[],
  limit = SOLD_ALTERNATIVES_LIMIT,
): Work[] {
  return pickSimilarAvailableWorks(work, publicWorks, limit).items;
}
