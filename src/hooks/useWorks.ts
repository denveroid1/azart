// Список работ: загрузка, удаление, сортировка/порядок. Вынесено из App.tsx (12.8),
// ужато в 12.9: форма — в useWorkEditor, настройки — в useSiteSettings.
// Владеет только списком, ошибками загрузки и категорией админки.
// Настройки сюда не принадлежат: loadWorks возвращает их вместе с галереей
// одним запросом, и useWorks передаёт их наружу через onSettingsLoaded.
// Сеть — только через galleryApi. notifyUser — здесь же: это решения хука,
// а не App (App только рендерит).
import { useCallback, useEffect, useState } from 'react';
import type { Lang, Work } from '../types.ts';
import { supabase, isSupabaseConfigured, gallery } from '../supabaseClient.ts';
import { sortedByOrder, swapOrder, moveItem, renumberOrder } from '../sort.ts';
import { workTitle } from '../i18n.ts';
import {
  loadWorks,
  deleteWork,
  deleteWorks,
  reorderWorks,
  flushPendingStorageCleanup,
} from '../galleryApi.ts';
import { notifyUser, reportError } from '../errors.ts';
import type { SiteSettings } from '../settings.ts';

type WorksT = {
  deleteFailed: string;
  saveFailed: string;
};

// Счётчик persistOrder — откат применяется только от последнего запроса.
let persistSeq = 0;

const DEMO: Work[] = [
  {
    id: '1',
    title_ru: 'Цветы ночи',
    title_en: 'Night Flowers',
    category: 'paintings',
    description_ru: 'Флюид-арт, яркие лепестки на чёрном фоне',
    description_en: 'Fluid art, bright petals on black',
    status: 'available',
    image_url: '',
    thumb_url: '',
    sort_order: 100,
  },
  {
    id: '2',
    title_ru: 'Золотое дерево',
    title_en: 'Golden Tree',
    category: 'paintings',
    description_ru: 'Силуэт дерева и кот',
    description_en: 'Tree silhouette and cat',
    status: 'available',
    image_url: '',
    thumb_url: '',
    sort_order: 90,
  },
];

export function useWorks({ t, lang, onSettingsLoaded }: {
  t: WorksT;
  lang: Lang;
  onSettingsLoaded: (settings: SiteSettings, error: string | null) => void;
}) {
  const [works, setWorks] = useState<Work[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [imagesFailed, setImagesFailed] = useState(false);
  const [adminCat, setAdminCat] = useState<'all' | Work['category']>('paintings');

  // Загрузка работ/фото/настроек — galleryApi.loadWorks через адаптер
  // gallery (см. supabaseClient.ts); файлы из отложенной очистки
  // добиваются после успешной загрузки галереи.
  // Настройки не храним здесь: отдаём в useSiteSettings через onSettingsLoaded.
  const load = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase || !gallery) {
      setWorks(DEMO);
      return;
    }
    const res = await loadWorks(gallery);
    if (res.galleryError) {
      reportError(res.galleryError, 'loadWorks');
      setLoadError(res.galleryError);
      setWorks([]);
      return;
    }
    setLoadError(null);
    setImagesFailed(res.imagesFailed);
    setWorks(res.works);
    onSettingsLoaded(res.settings, res.settingsError);
    void flushPendingStorageCleanup(gallery);
  }, [onSettingsLoaded]);
  useEffect(() => { load(); }, [load]);

  async function handleDelete(w: Work) {
    // Confirmation is shown by AdminPanel (visible bar). No confirm() here - no double prompt.
    if (isSupabaseConfigured && supabase && gallery) {
      const { error } = await deleteWork(gallery, w);
      if (error) {
        notifyUser(t.deleteFailed + error.message);
        return;
      }
    }
    setWorks((prev) => prev.filter((x) => x.id !== w.id));
  }

  async function handleBulkDelete(selectedIds: Set<string>) {
    if (!selectedIds || selectedIds.size === 0) return;
    // Confirmation is shown by AdminPanel (visible bar). No confirm() here - no double prompt.
    const toDelete = works.filter((w) => selectedIds.has(String(w.id)));
    if (isSupabaseConfigured && supabase && gallery) {
      // Один .in()-запрос вместо N последовательных delete — см. galleryApi.deleteWorks.
      // При ошибке БД ничего не удалено — Storage не трогаем.
      const { error } = await deleteWorks(gallery, toDelete);
      if (error) {
        notifyUser(t.deleteFailed + toDelete.map((w) => workTitle(w, lang)).join(', '));
        return;
      }
    }
    setWorks((prev) => prev.filter((x) => !selectedIds.has(String(x.id))));
  }

  async function persistOrder(next: Work[]) {
    const prev = works;
    const renumbered = renumberOrder(next);
    const seq = ++persistSeq;
    setWorks(renumbered);
    if (!isSupabaseConfigured || !supabase || !gallery) return;
    // Один RPC-вызов = одна транзакция: либо весь порядок сохранён, либо ничего.
    // Раньше было N отдельных UPDATE через Promise.all — падение посередине оставляло порядок «поплывшим».
    const { error } = await reorderWorks(gallery, sortedByOrder(renumbered).map((w) => w.id));
    // Откатываем только если после нас не стартовал более новый persistOrder:
    // иначе устаревшая ошибка затёрла бы более позднее изменение порядка.
    if (error) {
      if (seq === persistSeq) {
        setWorks(prev);
      }
      notifyUser(t.saveFailed);
    }
  }

  function move(w: Work, dir: number) {
    const next = moveItem(works, w.id, dir);
    if (next === works) return;
    persistOrder(next);
  }

  function onDrop(target: Work, draggedId: string) {
    if (!draggedId || draggedId === target.id) return;
    const dragged = works.find((x) => x.id === draggedId);
    if (!dragged || dragged.category !== target.category) return;
    persistOrder(swapOrder(works, draggedId, target.id));
  }

  return {
    works,
    loadError,
    imagesFailed,
    adminCat,
    setAdminCat,
    load,
    handleDelete,
    handleBulkDelete,
    persistOrder,
    move,
    onDrop,
  };
}

// Тип группы worksApi для AdminPanel: см. AuthState в useAuth.
export type WorksState = ReturnType<typeof useWorks>;
