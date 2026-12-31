export type Lang = 'ru' | 'en';
export type CategoryId = 'paintings' | 'stones' | 'art-objects';
export type PageId = 'home' | 'catalog' | CategoryId | 'about' | 'order' | 'privacy';
export type WorkStatus = 'available' | 'sold' | 'hidden';

// One work photo = one work_images row (up to 3 photos per work).
// The cover (image_url/thumb_url) remains the first photo.
export interface WorkImage {
  id: string;
  work_id: string;
  image_url: string;
  thumb_url?: string;
  sort_order?: number;
  show_in_room?: boolean;
}

export interface Work {
  id: string;
  title_ru: string;
  title_en?: string;
  category: CategoryId;
  description_ru?: string;
  description_en?: string;
  price?: number | null;
  status: WorkStatus;
  youtube_url?: string;
  image_url?: string;
  thumb_url?: string;
  images?: WorkImage[]; // All work photos, ordered by sort_order
  // Dimensions in cm. Depth is optional.
  width_cm?: number | null;
  height_cm?: number | null;
  depth_cm?: number | null;
  sort_order?: number;
  is_category_main?: boolean; // represents its category on the homepage category list
  is_on_main_page?: boolean; // the main work on the homepage
  style_key?: string | null; // one style from the vocabulary (work_attributes, kind 'style')
  tag_keys?: string[]; // tags from the vocabulary (work_attributes, kind 'tag')
  created_at?: string;
}

/** Form values for add/edit. Same shape as Work minus id/urls. */
export interface WorkForm {
  title_ru: string;
  title_en: string;
  category: CategoryId;
  description_ru: string;
  description_en: string;
  price: string;
  status: WorkStatus;
  youtube_url: string;
  // Dimensions are strings because an input field may be empty.
  width_cm: string;
  height_cm: string;
  depth_cm: string;
  is_category_main: boolean;
  is_on_main_page: boolean;
  style_key: string; // '' = no style
  tag_keys: string[]; // selected tag keys, in pick order
}

export interface OrderFormState {
  name: string;
  contact: string;
  workId: string; // 'custom' or a Work id
  work: string;
  message: string;
  budget: string;
}

/** One row of order_requests (admin Orders section). */
export const ORDER_STATUSES = ['new', 'replied', 'done'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface OrderRequest {
  id: string;
  name: string;
  contact: string;
  work_id?: string | null;
  work_title?: string;
  message?: string;
  budget?: string;
  lang?: string;
  status?: OrderStatus | string;
  is_read?: boolean; // true = admin opened the order detail window
  created_at?: string;
}

export type WorkAttributeKind = 'style' | 'tag';

// One row of work_attributes: one entry of the tag/style vocabulary.
// The key is immutable (filters and works reference it); labels are editable.
export interface WorkAttribute {
  id: string;
  kind: WorkAttributeKind;
  key: string;
  label_ru: string;
  label_en: string;
  sort_order?: number;
  is_active?: boolean;
  created_at?: string;
}
