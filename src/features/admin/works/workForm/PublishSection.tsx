import type { Texts } from '@/shared/i18n/i18n.ts';
import type { WorkForm } from '@/shared/core/types.ts';
import { CURRENCY_SYMBOL, type SiteCurrency } from '@/shared/lib/price.ts';

// Combined "Publishing & dimensions" section: price, status, W/H/D in one row, and main flags.
interface Props {
  t: Texts;
  currency: SiteCurrency;
  form: WorkForm;
  setForm: (f: WorkForm) => void;
}

export default function PublishSection({ t, currency, form, setForm }: Props) {
  return (
    <section className="workFormSection">
      <h3 className="workFormSectionTitle">{t.sectionPublish}</h3>
      <div className="formRow2">
        <label>
          {`${t.price}, ${CURRENCY_SYMBOL[currency]}`}
          <input
            type="number"
            min="1"
            step="1"
            inputMode="numeric"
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
      <div className="formRow3">
        <label>
          {t.widthCm}
          <input
            type="number"
            min="0"
            step="0.1"
            inputMode="decimal"
            placeholder="—"
            value={form.width_cm}
            onChange={(e) => setForm({ ...form, width_cm: e.target.value })}
          />
        </label>
        <label>
          {t.heightCm}
          <input
            type="number"
            min="0"
            step="0.1"
            inputMode="decimal"
            placeholder="—"
            value={form.height_cm}
            onChange={(e) => setForm({ ...form, height_cm: e.target.value })}
          />
        </label>
        <label>
          {t.depthCm}
          <input
            type="number"
            min="0"
            step="0.1"
            inputMode="decimal"
            placeholder="—"
            value={form.depth_cm}
            onChange={(e) => setForm({ ...form, depth_cm: e.target.value })}
          />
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
