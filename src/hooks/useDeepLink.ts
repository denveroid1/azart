// Роутинг и открытая карточка: URL <-> selected. Вынесено из App.tsx (12.8).
// Владеет route, страницей (с учётом админки), карточкой и её
// синхронизацией с URL, Escape, popstate, блокировкой скролла body.
// История карточки. Открытие из приложения — push (как было),
// листание стрелками — replace (одна карточка = один шаг истории).
// Закрытие: карточка открыта из приложения — history.back(), иначе
// «Назад» после закрытия крестиком снова открыл бы ту же карточку.
// Прямой заход по ссылке push'а не делал — закрытие заменяет URL
// на страницу категории (replaceState).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PageId, Work } from '../types.ts';
import { sortedByOrder } from '../sort.ts';
import { parseRoute, navigate, workPath } from '../router.ts';
import { resolveRouteWork, closeSelectedTarget } from '../deepLinkLogic.ts';

export function useDeepLink({ works, menuOpen, setMenuOpen }: { works: Work[]; menuOpen: boolean; setMenuOpen: React.Dispatch<React.SetStateAction<boolean>> }) {
  const [route, setRoute] = useState(() => parseRoute(window.location.pathname));
  const adminOpen = route.admin;
  // Вход в админку не сбрасывает страницу сайта. Роутер мапит /admin на page 'home',
  // поэтому запоминаем страницу до открытия админки и показываем её за панелью.
  // При прямой загрузке /admin страница неизвестна — home, как раньше.
  const [pageBeforeAdmin, setPageBeforeAdmin] = useState<PageId>('home');
  useEffect(() => { if(!adminOpen) setPageBeforeAdmin(route.page); }, [adminOpen, route.page]);
  const page = adminOpen ? pageBeforeAdmin : route.page;
  const [selected, setSelected] = useState<Work | null>(null);
  const publicWorks = useMemo(() => works.filter(w => w.status !== 'hidden'), [works]);

  const openedFromAppRef = useRef(false);
  function openWork(w: Work, opts?: { replace?: boolean }){
    setSelected(w);
    if(opts?.replace) navigate(workPath(w, works), { replace: true });
    else { openedFromAppRef.current = true; navigate(workPath(w, works)); }
  }

  const closeSelected = useCallback(() => {
    const target = closeSelectedTarget(selected, openedFromAppRef.current);
    setSelected(null);
    if (target.action === 'back') { openedFromAppRef.current = false; window.history.back(); }
    else if (target.action === 'replace') navigate(target.url, { replace: true });
  }, [selected]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if(e.key==='Escape'){ if(menuOpen){ setMenuOpen(false); return; } if(selected) closeSelected(); } };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, [selected, menuOpen, closeSelected, setMenuOpen]);

  useEffect(() => { const onPop = () => setRoute(parseRoute(window.location.pathname)); window.addEventListener('popstate', onPop); return () => window.removeEventListener('popstate', onPop); }, []);

  // Синхронизация открытой карточки с URL. Диплинк /paintings/<id>
  // открывает работу после загрузки списка; назад/закрытие — закрывает карточку.
  // selected намеренно не в зависимостях: эффект запускается сменой route/works.
  // Решения — в deepLinkLogic.resolveRouteWork (12.10), здесь только действия.
  /* eslint-disable react-hooks/exhaustive-deps */
  useEffect(() => {
    const res = resolveRouteWork(works, route, window.location.pathname, selected ? String(selected.id) : null);
    if (res.kind === 'waiting') return;
    if (res.kind === 'found') {
      if (selected?.id !== res.work.id) { setSelected(res.work); openedFromAppRef.current = false; }
      if (res.needsCanonical) navigate(res.canonical, { replace: true });
    } else if (res.kind === 'notFound') {
      if (window.location.pathname !== res.fallbackPath) navigate(res.fallbackPath, { replace: true });
    } else if (res.clearSelected) {
      // «Назад» браузера при открытой карточке: сбрасываем флаг, чтобы
      // крестик потом не сделал лишний history.back().
      setSelected(null);
      openedFromAppRef.current = false;
    }
  }, [works, route.work, route.page]);
  /* eslint-enable react-hooks/exhaustive-deps */

  useEffect(() => { document.body.style.overflow = (selected || adminOpen) ? 'hidden' : ''; return () => { document.body.style.overflow = ''; }; }, [selected, adminOpen]);

  // Порядок — всегда через sortedByOrder: publicWorks из базы приходит без сортировки,
  // и aboutWork брал publicWorks[0] как попало (а heroWork — отсортированный).
  const selectedCatWorks = selected ? sortedByOrder(publicWorks.filter(w => w.category === selected.category)) : [];
  const selectedIdx = selected ? selectedCatWorks.findIndex(w => String(w.id) === String(selected.id)) : -1;
  const goSelected = (d: number) => { if(selectedCatWorks.length < 2 || selectedIdx < 0) return; openWork(selectedCatWorks[(selectedIdx + d + selectedCatWorks.length) % selectedCatWorks.length], { replace: true }); };

  return { route, page, adminOpen, pageBeforeAdmin, selected, setSelected, openWork, closeSelected, goSelected, selectedIdx, selectedCatWorks, publicWorks };
}
