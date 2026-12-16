// Gallery filters for category pages (13.1, extended in 13.6.2 with style/tags).
// Pure functions, so they are unit-tested without rendering.
// A work matches when it passes the status filter, the size filter, the
// style filter, the tags filter and the name search at the same time.
// Empty/whitespace search matches everything.
import type { Work } from '@/shared/core/types.ts';
import { SIZE_THRESHOLDS } from '@/shared/core/config.ts';

export type StatusFilter = 'all' | 'available' | 'sold';
export type SizeFilter = 'all' | 'small' | 'medium' | 'large';

export type GalleryFilters = {
  status: StatusFilter;
  size: SizeFilter;
  query: string;
  /** 'all' or one style key. A work without a style matches only 'all'. */
  style: string;
  /** Selected tag keys: a work must have ANY of them (OR). Empty = no tag filter. */
  tags: string[];
};

// Vocabulary labels for the name search, keyed by `style:<key>` / `tag:<key>`
// (a style and a tag may share the same key with different labels).
// Values are [label_ru, label_en]. Built by GalleryPage from the entries.
export type VocabularyLabels = Map<string, string[]>;

// Size is the work's largest side in cm: the max of width_cm, height_cm and
// depth_cm. A work with no dimensions at all has no size bucket.
// Thresholds come from SIZE_THRESHOLDS in config.ts: every category has an
// explicit entry there, and there is no implicit default fallback.
export function largestSide(work: Work): number | null {
  const sides = [work.width_cm, work.height_cm, work.depth_cm].filter(
    (v): v is number => typeof v === 'number',
  );
  return sides.length > 0 ? Math.max(...sides) : null;
}

export function sizeBucket(work: Work): SizeFilter | null {
  const largest = largestSide(work);
  if (largest === null) return null;
  const t = SIZE_THRESHOLDS[work.category];
  if (largest < t.small) return 'small';
  if (largest <= t.medium) return 'medium';
  return 'large';
}

// The search covers both names (title_ru and title_en) regardless of the
// site language: a visitor on the English site can still find a work by its
// Russian name, and vice versa. It also covers the labels of the work's
// style and tags, so a visitor can find works by tag ("sea", "море").
// The vocabulary keys themselves are NOT searchable: labels are what
// visitors see, keys are internal.
export function matchesName(
  work: Work,
  query: string,
  labels: VocabularyLabels = new Map(),
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  // title_en is optional, so terms may hold undefined; the check below
  // treats it as an empty string.
  const terms: Array<string | undefined> = [work.title_ru, work.title_en];
  if (work.style_key) {
    const styleLabels = labels.get(`style:${work.style_key}`);
    if (styleLabels) terms.push(...styleLabels);
  }
  for (const key of work.tag_keys ?? []) {
    const tagLabels = labels.get(`tag:${key}`);
    if (tagLabels) terms.push(...tagLabels);
  }
  return terms.some((term) => (term ?? '').toLowerCase().includes(q));
}

export function filterWorks(
  works: Work[],
  filters: GalleryFilters,
  labels: VocabularyLabels = new Map(),
): Work[] {
  return works.filter((w) => {
    if (filters.status !== 'all' && w.status !== filters.status) return false;
    if (filters.size !== 'all') {
      const bucket = sizeBucket(w);
      // No dimensions -> unknown size: show in every size bucket,
      // the card marks it as "size not specified".
      if (bucket !== null && bucket !== filters.size) return false;
    }
    // Style: exact key. A work without a style is not "any style":
    // it appears only with the 'all' style filter.
    if (filters.style !== 'all' && w.style_key !== filters.style) return false;
    // Tags: the work must have ANY selected tag (OR, not AND): picking
    // "sea" and "flowers" shows works with sea, works with flowers, and
    // works with both. A visitor narrows by adding style/size/status,
    // not by stacking tags.
    if (filters.tags.length > 0) {
      const keys = w.tag_keys ?? [];
      if (!filters.tags.some((t) => keys.includes(t))) return false;
    }
    return matchesName(w, filters.query, labels);
  });
}
