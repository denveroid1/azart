import type { Work } from '@/shared/core/types.ts';
import { workPath } from '@/shared/routing/router.ts';

export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

export interface ShareNavigator {
  share?: (data: { title?: string; url?: string }) => Promise<void>;
  clipboard?: { writeText: (text: string) => Promise<void> };
}

// Native share sheet only on touch devices: desktop Chrome opens the Windows
// share popup and closes it immediately, resolving as if sharing succeeded,
// so on desktop the predictable behaviour is copying the link.
export function browserShareNavigator(): ShareNavigator {
  const nav = window.navigator as ShareNavigator;
  const touch = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  return touch ? nav : { clipboard: nav.clipboard };
}

export function buildWorkShareUrl(work: Work, origin: string, pathname?: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const prefix = `/${work.category}/`;
  const path = pathname && pathname.startsWith(prefix) ? pathname : workPath(work);
  return `${cleanOrigin}${path}`;
}

export async function shareWorkLink({
  url,
  title,
  navigatorObj,
  fallbackCopy,
}: {
  url: string;
  title: string;
  navigatorObj?: ShareNavigator;
  fallbackCopy?: (text: string) => boolean;
}): Promise<ShareOutcome> {
  if (navigatorObj?.share) {
    try {
      await navigatorObj.share({ title, url });
      return 'shared';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return 'cancelled';
    }
  }

  if (navigatorObj?.clipboard?.writeText) {
    try {
      await navigatorObj.clipboard.writeText(url);
      return 'copied';
    } catch {
      // Fall through to legacy copy when clipboard permissions are unavailable.
    }
  }

  if (fallbackCopy && fallbackCopy(url)) {
    return 'copied';
  }

  return 'failed';
}
