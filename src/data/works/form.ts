// Constants and work-form mapping (add / edit).
// Extracted from App.tsx: a clean form and Work -> WorkForm mapping,
// so both operations (opening Add and Edit) do not
// drift in their fields. EMPTY_FORM is a singleton: state always receives
// a copy ({ ...EMPTY_FORM }); the object itself is never mutated.
// Tag keys are replaced as a whole array, never pushed in place:
// the copy shares EMPTY_FORM.tag_keys until the first pick.
import type { Work, WorkForm } from '@/shared/core/types.ts';

export const EMPTY_FORM: WorkForm = {
  title_ru: '',
  title_en: '',
  category: 'paintings',
  description_ru: '',
  description_en: '',
  price: '',
  status: 'available',
  youtube_url: '',
  width_cm: '',
  height_cm: '',
  depth_cm: '',
  is_category_main: false,
  is_on_main_page: false,
  style_key: '',
  tag_keys: [],
};

// Work -> WorkForm: dimensions are numbers in the database and strings in input fields
// (an empty field is '', not 0). null/undefined also become ''.
export function workToForm(w: Work): WorkForm {
  return {
    title_ru: w.title_ru || '',
    title_en: w.title_en || '',
    category: w.category,
    description_ru: w.description_ru || '',
    description_en: w.description_en || '',
    price: w.price != null ? String(w.price) : '',
    status: w.status,
    youtube_url: w.youtube_url || '',
    width_cm: w.width_cm != null ? String(w.width_cm) : '',
    height_cm: w.height_cm != null ? String(w.height_cm) : '',
    depth_cm: w.depth_cm != null ? String(w.depth_cm) : '',
    is_category_main: !!w.is_category_main,
    is_on_main_page: !!w.is_on_main_page,
    style_key: w.style_key || '',
    // A fresh array per form: EMPTY_FORM.tag_keys is shared, never mutate it in place.
    tag_keys: [...(w.tag_keys || [])],
  };
}

// Parse a dimension from an input field: comma as decimal separator; empty / 0 /
// negative / invalid input becomes null (the database receives NULL, not 0).
export function parseDimension(s: string): number | null {
  const v = parseFloat(s.replace(',', '.'));
  return Number.isFinite(v) && v > 0 ? v : null;
}
