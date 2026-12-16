// Pure describe-artwork helper: the vocabulary the model may choose from.
// The vocabulary lives in the work_attributes table; the Edge Function loads the
// active entries and this module turns them into a prompt block and validates
// what the model returns. Keys are immutable, labels are only for the prompt:
// the model must return keys, never labels.
export interface VocabularyEntry {
  kind: string;
  key: string;
  label_ru: string;
  label_en: string;
}

// At most this many tags come back from one generation: the work form shows the
// picked tags as chips, and more than three is noise, not information.
export const MAX_TAG_KEYS = 3;

// Prompt block listing the vocabulary. Empty when there is nothing to choose
// from (database unavailable, or no active entries): the model then returns
// empty attributes, and sanitizeAttributes drops anything it invents.
export function buildVocabularyBlock(entries: VocabularyEntry[]): string {
  const styles = entries.filter((e) => e.kind === 'style');
  const tags = entries.filter((e) => e.kind === 'tag');
  if (styles.length === 0 && tags.length === 0) return '';
  const line = (e: VocabularyEntry) =>
    e.key + ' — ' + (e.label_ru || e.key) + ' / ' + (e.label_en || e.key);
  let block =
    'Also choose attributes from the vocabulary below and return them as style_key (one style) and tag_keys (tags). ';
  if (styles.length > 0) {
    block +=
      'Choose exactly ONE style that best matches the work and return its key as style_key. Styles: ' +
      styles.map(line).join('; ') +
      '. ';
  }
  if (tags.length > 0) {
    block +=
      'Choose up to ' +
      MAX_TAG_KEYS +
      ' tags that are actually visible in the work and return their keys as tag_keys. Tags: ' +
      tags.map(line).join('; ') +
      '. ';
  }
  block +=
    'If no style fits, return style_key as an empty string. If no tags fit, return tag_keys as an empty array. Return keys exactly as listed — never invent a key.';
  return block;
}

// The model may return an unknown key, a key of the wrong kind, duplicates,
// or a non-array: keep only keys that exist in the vocabulary with the right kind.
export function sanitizeAttributes(
  parsed: Record<string, unknown>,
  entries: VocabularyEntry[],
): { style_key: string; tag_keys: string[] } {
  const styleKeys = new Set(entries.filter((e) => e.kind === 'style').map((e) => e.key));
  const tagKeys = new Set(entries.filter((e) => e.kind === 'tag').map((e) => e.key));
  const style_key =
    typeof parsed.style_key === 'string' && styleKeys.has(parsed.style_key) ? parsed.style_key : '';
  const rawTags = Array.isArray(parsed.tag_keys) ? parsed.tag_keys : [];
  const tag_keys = [
    ...new Set(rawTags.filter((k): k is string => typeof k === 'string' && tagKeys.has(k))),
  ].slice(0, MAX_TAG_KEYS);
  return { style_key, tag_keys };
}
