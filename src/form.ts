// Константы и маппинг формы работы (добавление / редактирование).
// Вынесено из App.tsx: чистая форма и перевод Work -> WorkForm,
// чтобы обе операции (открытие «Добавить» и «Редактировать») не
// расходились по полям. EMPTY_FORM — синглтон: в state всегда
// кладём копию ({ ...EMPTY_FORM }), сам объект не мутируем.
import type { Work, WorkForm } from './types.ts';

export const EMPTY_FORM: WorkForm = { title_ru:'', title_en:'', category:'paintings', description_ru:'', description_en:'', price:'', status:'available', youtube_url:'', width_cm:'', height_cm:'', depth_cm:'', is_category_main:false, is_on_main_page:false };

// Work -> WorkForm: размеры — числа в БД, строки в полях ввода
// (пустое поле — '', а не 0). null/undefined — тоже ''.
export function workToForm(w: Work): WorkForm {
  return {
    title_ru: w.title_ru || '', title_en: w.title_en || '', category: w.category,
    description_ru: w.description_ru || '', description_en: w.description_en || '',
    price: w.price || '', status: w.status, youtube_url: w.youtube_url || '',
    width_cm: w.width_cm != null ? String(w.width_cm) : '',
    height_cm: w.height_cm != null ? String(w.height_cm) : '',
    depth_cm: w.depth_cm != null ? String(w.depth_cm) : '',
    is_category_main: !!w.is_category_main, is_on_main_page: !!w.is_on_main_page,
  };
}

// Размер из поля ввода: запятая как разделитель, пустое / 0 /
// отрицательное / мусор — null (в БД уйдёт NULL, а не 0).
export function parseDimension(s: string): number | null {
  const v = parseFloat(s.replace(',', '.'));
  return Number.isFinite(v) && v > 0 ? v : null;
}
