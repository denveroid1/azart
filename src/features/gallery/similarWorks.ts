import type { Work } from '@/shared/core/types.ts';
import { sortedByOrder } from '@/data/works/sort.ts';

export const SOLD_ALTERNATIVES_LIMIT = 3;

// Suggest up to 3 available works from the same category when viewing a sold work,
// keeping gallery order and never recommending sold/hidden works or the work itself.
export function pickAvailableFromSameCategory(
  work: Pick<Work, 'id' | 'category' | 'status'>,
  publicWorks: readonly Work[],
  limit = SOLD_ALTERNATIVES_LIMIT,
): Work[] {
  if (work.status !== 'sold' || limit <= 0) return [];
  const sameCategoryAvailable = publicWorks.filter(
    (candidate) =>
      candidate.category === work.category &&
      candidate.status === 'available' &&
      String(candidate.id) !== String(work.id),
  );
  return sortedByOrder(sameCategoryAvailable).slice(0, limit);
}
