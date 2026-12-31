// Single source of truth for application magic numbers and string keys.
import type { CategoryId } from '@/shared/core/types.ts';
// Rule: any value that affects behavior in two or more places
// (or must change when a limit changes) belongs here only —
// code must use these constants rather than hardcoded literals.

// Photos
export const MAX_PHOTOS_PER_WORK = 3;
export const MAX_UPLOAD_FILE_SIZE_BYTES = 50 * 1024 * 1024;
export const IMAGE_FULL_MAX_SIDE_PX = 1600;
export const IMAGE_FULL_JPEG_QUALITY = 0.85;
export const IMAGE_THUMB_MAX_SIDE_PX = 800;
export const IMAGE_THUMB_JPEG_QUALITY = 0.8;

// Gallery size buckets (13.1): thresholds in cm for the largest side of a
// work. Each category has its own scale — stones are the smallest, art-objects in
// the middle, paintings the largest. Every category has an explicit entry:
// adding a new category fails typecheck until its thresholds are chosen.
export const SIZE_THRESHOLDS: Record<CategoryId, { small: number; medium: number }> = {
  paintings: { small: 20, medium: 30 },
  stones: { small: 5, medium: 10 },
  'art-objects': { small: 15, medium: 20 },
};

// Gallery / ordering
export const DB_PAGE_SIZE = 1000;
export const GALLERY_IMAGES_PAGE_SIZE = DB_PAGE_SIZE;
export const SORT_ORDER_STEP = 10;
export const LATEST_WORKS_COUNT = 8;

// Storage
export const STORAGE_BUCKET = 'paintings';
export const STORAGE_LIST_LIMIT = 100;
// Timers
export const COPIED_EMAIL_RESET_MS = 2500;
export const SHARE_COPIED_RESET_MS = 2500;

// Photo zoom (WorkLightbox)
export const ZOOM_MIN_SCALE = 1;
export const ZOOM_MAX_SCALE = 3;
export const ZOOM_STEP = 0.5;
export const ZOOM_TOGGLE_SCALE = 2.2;

// localStorage keys (access only through safe* helpers from storage.ts)
export const LANG_STORAGE_KEY = 'azart-lang';
export const FORM_DRAFT_STORAGE_KEY = 'azart-form-draft';
export const PENDING_CLEANUP_STORAGE_KEY = 'azart-pending-storage-cleanup';
export const ADMIN_LAST_ACTIVITY_STORAGE_KEY = 'azart-admin-last-activity';
