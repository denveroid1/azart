// Single source of truth for application magic numbers and string keys.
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

// Gallery / ordering
export const DB_PAGE_SIZE = 1000;
export const GALLERY_IMAGES_PAGE_SIZE = DB_PAGE_SIZE;
export const SORT_ORDER_STEP = 10;
export const LATEST_WORKS_COUNT = 4;

// Storage
export const STORAGE_BUCKET = 'paintings';
export const STORAGE_LIST_LIMIT = 100;
// Timers
export const COPIED_EMAIL_RESET_MS = 2500;

// localStorage keys (access only through safe* helpers from storage.ts)
export const LANG_STORAGE_KEY = 'azart-lang';
export const FORM_DRAFT_STORAGE_KEY = 'azart-form-draft';
export const PENDING_CLEANUP_STORAGE_KEY = 'azart-pending-storage-cleanup';
