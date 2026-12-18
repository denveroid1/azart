// Browser tab title: home page uses the full site title, other pages and open works
// use "<name> — AZart". Pure function, so it is covered by tests (pageTitle.test.ts).
import type { Lang, PageId, Work } from '@/shared/core/types.ts';
import { CATS, catName, workTitle, type Texts } from '@/shared/i18n/i18n.ts';

const BRAND = 'AZart';

export function pageTitle(args: {
  t: Pick<Texts, 'siteTitle' | 'about' | 'order' | 'catalogNav' | 'privacyTitle'>;
  lang: Lang;
  page: PageId;
  work?: Work | null;
}): string {
  const { t, lang, page, work } = args;
  // An open work card wins over the page behind it; an untitled work falls back to the page.
  const wt = work ? workTitle(work, lang).trim() : '';
  if (wt) return `${wt} — ${BRAND}`;
  if (page === 'home') return t.siteTitle;
  let label = '';
  if (page === 'about') label = t.about;
  else if (page === 'order') label = t.order;
  else if (page === 'catalog') label = t.catalogNav;
  else if (page === 'privacy') label = t.privacyTitle;
  else {
    const c = CATS.find((x) => x.id === page);
    if (c) label = catName(c, lang);
  }
  return label ? `${label} — ${BRAND}` : t.siteTitle;
}
