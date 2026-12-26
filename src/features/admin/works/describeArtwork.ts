// AI description of a work: photo -> describe-artwork Edge Function (Gemini) -> draft text.
// Extracted from WorkFormModal (12.11.3). The component keeps only the button and the message;
// everything that can go wrong lives here and is covered by describeArtwork.test.ts:
// choosing the photo, the request, turning the server answer into a user-facing message.
//
// Nothing is saved automatically: the caller inserts the returned fields into the form
// (applyDescription), and editing and saving remain manual. That includes the style
// and tags the model picked from the vocabulary: they fill the form's style dropdown
// and tag chips, and the user can change them before saving.
//
// Browser-only parts (fetching a photo, scaling it, calling the Edge Function) are passed in
// as DescribeDeps, so tests run in Node with fakes.
import type { Texts } from '@/shared/i18n/i18n.ts';
import type { Work, WorkForm, WorkImage } from '@/shared/core/types.ts';

export type DescribeMessages = Pick<
  Texts,
  | 'describeNoPhoto'
  | 'describeNoSupabase'
  | 'describeError'
  | 'describeQuota'
  | 'describeNoKey'
  | 'describeNoAccess'
  | 'describeTooLarge'
>;

export interface DescribeFields {
  title_ru: string;
  title_en: string;
  description_ru: string;
  description_en: string;
  style_key: string; // '' = the model picked no style (or the vocabulary was empty)
  tag_keys: string[]; // [] = the model picked no tags
}

export type DescribeResult =
  { kind: 'ok'; fields: DescribeFields } | { kind: 'error'; message: string };

// Minimal shape of supabase.functions.invoke: the real client in the browser, a fake in tests.
export type DescribeInvoke = (
  name: string,
  opts: { body: Record<string, unknown> },
) => Promise<{ data: unknown; error: { message?: string; context?: unknown } | null }>;

export interface DescribeDeps {
  invoke: DescribeInvoke | null; // null: Supabase is not configured
  fetchBlob: (url: string) => Promise<Blob>;
  scale: (blob: Blob) => Promise<{ image: string; mimeType: string }>;
}

export interface DescribeInput {
  files: File[]; // new photos chosen in the form
  keptImages: WorkImage[]; // existing photos that are kept (edit mode)
  editing: Work | null;
  category: string;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

function text(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function keys(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((k): k is string => typeof k === 'string');
}

// The stored photo that stands in when no new file was chosen: the first kept photo, otherwise
// the cover of the work being edited. Empty string when there is none.
// The form uses it for the preview, the request uses it to know what to download.
export function workPhotoSourceUrl(keptImages: WorkImage[], editing: Work | null): string {
  const first = keptImages[0];
  if (first) return first.thumb_url || first.image_url;
  return editing ? editing.thumb_url || editing.image_url || '' : '';
}

// User-facing text for an answer that is not { ok: true }.
async function readErrorBody(error: unknown): Promise<unknown> {
  if (typeof error !== 'object' || error === null || !('context' in error)) return null;
  const { context } = error;
  if (!(context instanceof Response)) return null;
  try {
    return await context.clone().json();
  } catch {
    return null;
  }
}

export function describeFailureMessage(data: unknown, t: DescribeMessages): string {
  const d = isRecord(data) ? data : null;
  if (d?.detail) return 'Gemini: ' + String(d.detail);
  switch (d?.error) {
    case 'quota':
      return t.describeQuota;
    case 'no_key':
      return t.describeNoKey;
    case 'unauthorized':
    case 'forbidden':
      return t.describeNoAccess;
    case 'too_large':
      return t.describeTooLarge;
    default:
      return t.describeError;
  }
}

// The generated values fill only what was returned: an empty answer keeps what is in the form.
// A returned style replaces the form's style, returned tags replace the form's tags.
export function applyDescription(form: WorkForm, f: DescribeFields): WorkForm {
  return {
    ...form,
    title_ru: f.title_ru || form.title_ru,
    title_en: f.title_en || form.title_en,
    description_ru: f.description_ru || form.description_ru,
    description_en: f.description_en || form.description_en,
    style_key: f.style_key || form.style_key,
    tag_keys: f.tag_keys.length > 0 ? [...f.tag_keys] : form.tag_keys,
  };
}

export async function requestDescription(
  input: DescribeInput,
  deps: DescribeDeps,
  t: DescribeMessages,
): Promise<DescribeResult> {
  const file = input.files[0];
  const url = file ? '' : workPhotoSourceUrl(input.keptImages, input.editing);
  if (!file && !url) return { kind: 'error', message: t.describeNoPhoto };
  try {
    const blob: Blob = file ?? (await deps.fetchBlob(url));
    const payload = await deps.scale(blob);
    if (!deps.invoke) return { kind: 'error', message: t.describeNoSupabase };
    const { data, error } = await deps.invoke('describe-artwork', {
      body: {
        ...payload,
        medium: input.category,
        excludeId: input.editing ? input.editing.id : null,
      },
    });
    if (error) {
      const errBody = await readErrorBody(error);
      if (isRecord(errBody) && (errBody.detail || errBody.error)) {
        return { kind: 'error', message: describeFailureMessage(errBody, t) };
      }
      return { kind: 'error', message: error.message || t.describeError };
    }
    if (!isRecord(data) || !data.ok) {
      return { kind: 'error', message: describeFailureMessage(data, t) };
    }
    return {
      kind: 'ok',
      fields: {
        title_ru: text(data.title_ru),
        title_en: text(data.title_en),
        description_ru: text(data.description_ru),
        description_en: text(data.description_en),
        style_key: text(data.style_key),
        tag_keys: keys(data.tag_keys),
      },
    };
  } catch {
    return { kind: 'error', message: t.describeError };
  }
}
