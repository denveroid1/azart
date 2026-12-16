import type { Texts } from '@/shared/i18n/i18n.ts';
import type { Lang, WorkAttribute, WorkForm } from '@/shared/core/types.ts';

// "Style and tags" section of the work form: one style (dropdown) and several tags (chips),
// both from the vocabulary. Only active entries are offered; a style/tag the work already has
// but that is no longer active stays visible until it is removed, so saving the form
// cannot silently drop it. Deactivated entries are never offered for new picks.
interface Props {
  t: Texts;
  lang: Lang;
  form: WorkForm;
  setForm: (f: WorkForm) => void;
  entries: WorkAttribute[];
  vocabularyLoading: boolean;
  vocabularyError: string | null;
}

function labelOf(entry: WorkAttribute, lang: Lang): string {
  return lang === 'ru' ? entry.label_ru : entry.label_en;
}

export default function AttributesSection({
  t,
  lang,
  form,
  setForm,
  entries,
  vocabularyLoading,
  vocabularyError,
}: Props) {
  const styles = entries.filter((e) => e.kind === 'style' && e.is_active !== false);
  const tags = entries.filter((e) => e.kind === 'tag' && e.is_active !== false);
  // Stale picks: in the form but no longer among the active entries.
  const staleStyle = form.style_key
    ? entries.find((e) => e.kind === 'style' && e.key === form.style_key)
    : undefined;
  const staleTagKeys = form.tag_keys.filter((k) => !tags.some((e) => e.key === k));
  const toggleTag = (key: string) =>
    setForm({
      ...form,
      tag_keys: form.tag_keys.includes(key)
        ? form.tag_keys.filter((k) => k !== key)
        : [...form.tag_keys, key],
    });
  return (
    <section className="workFormSection">
      <h3 className="workFormSectionTitle">{t.workStyle}</h3>
      {vocabularyError ? <p className="settingsError">{t.vocabularyLoadFailed}</p> : null}
      <label>
        <select
          aria-label={t.workStyle}
          value={form.style_key}
          onChange={(e) => setForm({ ...form, style_key: e.target.value })}
        >
          <option value="">{t.workStyleNone}</option>
          {styles.map((e) => (
            <option key={e.id} value={e.key}>
              {labelOf(e, lang)}
            </option>
          ))}
          {staleStyle && !styles.some((e) => e.key === staleStyle.key) && (
            <option key={staleStyle.id} value={staleStyle.key}>
              {labelOf(staleStyle, lang)}
            </option>
          )}
          {form.style_key &&
            !entries.some((e) => e.kind === 'style' && e.key === form.style_key) && (
              <option value={form.style_key}>{form.style_key}</option>
            )}
        </select>
      </label>
      <span className="attrTagsLabel workFormSectionTitle">{t.workTags}</span>
      <div className="attrTags">
        {tags.map((e) => {
          const selected = form.tag_keys.includes(e.key);
          return (
            <button
              key={e.id}
              type="button"
              className={selected ? 'attrTag attrTagOn' : 'attrTag'}
              aria-pressed={selected}
              onClick={() => toggleTag(e.key)}
            >
              {labelOf(e, lang)}
            </button>
          );
        })}
        {staleTagKeys.map((key) => {
          const entry = entries.find((e) => e.kind === 'tag' && e.key === key);
          return (
            <button
              key={'stale-' + key}
              type="button"
              className="attrTag attrTagOn attrTagStale"
              aria-pressed={true}
              onClick={() => toggleTag(key)}
            >
              {entry ? labelOf(entry, lang) : key}
            </button>
          );
        })}
        {!vocabularyLoading && !tags.length && !staleTagKeys.length && (
          <p className="orderNote">{t.vocabularyEmpty}</p>
        )}
      </div>
    </section>
  );
}
