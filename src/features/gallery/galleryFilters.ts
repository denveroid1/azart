// Gallery filters for category pages (13.1).
// Pure functions, so they are unit-tested without rendering.
// A work matches when it passes the status filter, the size filter and the
// name search at the same time. Empty/whitespace search matches everything.
import type { Work } from '@/shared/core/types.ts';
import { SIZE_THRESHOLDS } from '@/shared/core/config.ts';

export type StatusFilter = 'all' | 'available' | 'sold';
export type SizeFilter = 'all' | 'small' | 'medium' | 'large';

export type GalleryFilters = {
  status: StatusFilter;
  size: SizeFilter;
  query: string;
};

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
// Russian name, and vice versa.
export function matchesName(work: Work, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [work.title_ru, work.title_en].some((name) => (name ?? '').toLowerCase().includes(q));
}

export function filterWorks(works: Work[], filters: GalleryFilters): Work[] {
  return works.filter((w) => {
    if (filters.status !== 'all' && w.status !== filters.status) return false;
    if (filters.size !== 'all') {
      const bucket = sizeBucket(w);
      // No dimensions -> unknown size: show in every size bucket,
      // the card marks it as "size not specified".
      if (bucket !== null && bucket !== filters.size) return false;
    }
    return matchesName(w, filters.query);
  });
}
