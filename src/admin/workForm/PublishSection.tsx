import type { Texts } from '@/shared/i18n/i18n.ts';
import type { WorkForm } from '@/shared/core/types.ts';

// "Publishing" section of the work form: price, status, and the two "main" flags.
interface Props {
  t: Texts;
  form: WorkForm;
  setForm: (f: WorkForm) => void;
}

export default function PublishSection({ t, form, setForm }: Props) {
  return (
    <section className="workFormSection">
      <h3 className="workFormSectionTitle">{t.sectionPublish}</h3>
      <div className="formRow2">
        <label>
          {t.price}
          <input
            value={form.price}
            onChange={(e) => setForm({ ...form, price: e.target.value })}
            placeholder={t.pricePh}
          />
        </label>
        <label>
          {t.status}
          <select
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value as WorkForm['status'] })}
          >
            <option value="available">{t.available}</option>
            <option value="sold">{t.sold}</option>
            <option value="hidden">{t.hidden}</option>
          </select>
        </label>
      </div>
      <div className="formChecks">
        <label className="formCheck">
          <input
            type="checkbox"
            checked={form.is_category_main}
            onChange={(e) => setForm({ ...form, is_category_main: e.target.checked })}
          />
          {t.categoryMain}
        </label>
        <label className="formCheck">
          <input
            type="checkbox"
            checked={form.is_on_main_page}
            onChange={(e) => setForm({ ...form, is_on_main_page: e.target.checked })}
          />
          {t.onMainPage}
        </label>
      </div>
    </section>
  );
}
