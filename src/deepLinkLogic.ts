// Чистая логика диплинка из useDeepLink (12.10): решения без window/React.
// Хук остался тонкой обёрткой (состояние, эффекты, navigate),
// а ветвления — здесь и покрыты тестами: что делать при смене route,
// как закрывать карточку.
//
// resolveRouteWork: currentPathname — параметром, а не из window.location:
// в тесте передаётся строка, в хуке — window.location.pathname.
// selectedId — id уже открытой карточки (null, если закрыта).
import type { Work } from './types.ts';
import { findWork, workPath, PAGE_PATHS, type Route } from './router.ts';

export type RouteWorkResolution =
  | { kind: 'waiting' } // works ещё не загрузились — эффект ждёт
  | { kind: 'found'; work: Work; canonical: string; needsCanonical: boolean }
  | { kind: 'notFound'; fallbackPath: string } // чужой id/слаг — назад на страницу категории
  | { kind: 'noWork'; clearSelected: boolean }; // route без работы: «Назад» при открытой карточке

export function resolveRouteWork(
  works: Work[],
  route: Route,
  currentPathname: string,
  selectedId: string | null,
): RouteWorkResolution {
  if (route.work) {
    if (!works.length) return { kind: 'waiting' };
    // Сначала ищем в категории из URL; не нашли — ищем везде и
    // канонизируем (чужая категория /paintings/<камень> -> /stones/<id>).
    // ID и чужой слаг канонизируются в /<category>/<слаг>. Повторного редиректа
    // нет: после navigate route уже совпадает с workPath(found).
    const found = findWork(works, route.work, route.page) ?? findWork(works, route.work);
    if (found) {
      // Канонический URL — слаг из английского названия.
      // ID и чужая категория канонизируются сюда же.
      const canonical = workPath(found, works);
      return {
        kind: 'found',
        work: found,
        canonical,
        needsCanonical: found.category !== route.page || currentPathname !== canonical,
      };
    }
    return { kind: 'notFound', fallbackPath: PAGE_PATHS[route.page] };
  }
  return { kind: 'noWork', clearSelected: selectedId !== null };
}

export type CloseSelectedTarget =
  | { action: 'none' } // карточка уже закрыта — делать нечего
  | { action: 'back' } // открыта из приложения — history.back()
  | { action: 'replace'; url: string }; // прямой заход — replace на страницу категории

// Закрытие: карточка открыта из приложения — history.back(), иначе
// «Назад» после закрытия крестиком снова открыл бы ту же карточку.
// Прямой заход по ссылке push'а не делал — закрытие заменяет URL
// на страницу категории (replaceState).
export function closeSelectedTarget(
  selected: Work | null,
  openedFromApp: boolean,
): CloseSelectedTarget {
  if (!selected) return { action: 'none' };
  if (openedFromApp) return { action: 'back' };
  return { action: 'replace', url: '/' + selected.category };
}
