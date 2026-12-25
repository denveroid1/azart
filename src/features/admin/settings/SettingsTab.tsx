import { useEffect, useRef, useState } from 'react';
import type { SiteSettingsState } from '@/data/settings/useSiteSettings.ts';
import {
  GALLERY_PAGE_SIZE_OPTIONS,
  SESSION_IDLE_TIMEOUT_OPTIONS,
  SETTINGS_FIELDS,
} from '@/data/settings/settings.ts';
import { SITE_CURRENCIES, type SiteCurrency } from '@/shared/lib/price.ts';
import { youtubeIdFromUrl } from '@/shared/lib/youtube.ts';
import type { Texts } from '@/shared/i18n/i18n.ts';
import type { VocabularyState } from '@/data/vocabulary/useVocabulary.ts';
import { IcoCheck } from '@/shared/ui/icons.tsx';
import VocabularySection from './VocabularySection.tsx';

const CURRENCY_LABEL_KEY: Record<SiteCurrency, 'currencyUSD' | 'currencyEUR' | 'currencyILS'> = {
  USD: 'currencyUSD',
  EUR: 'currencyEUR',
  ILS: 'currencyILS',
};

const SAVED_FEEDBACK_MS = 3000;

type SaveFeedback = { kind: 'ok' | 'err'; text: string } | null;

// Settings tab: a single General settings card (one Save button + inline status)
// followed by the Vocabulary section (styles & tags).
export interface SettingsTabProps {
  t: Texts;
  settingsApi: SiteSettingsState;
  vocabularyApi: VocabularyState;
}

export default function SettingsTab({ t, settingsApi, vocabularyApi }: SettingsTabProps) {
  const [settingsDraft, setSettingsDraft] = useState<Record<string, string>>({
    ...settingsApi.settings,
  });
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [feedback, setFeedback] = useState<SaveFeedback>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setSettingsDraft({ ...settingsApi.settings });
  }, [settingsApi.settings]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  function clearFeedback() {
    if (feedbackTimerRef.current !== null) {
      clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
    setFeedback(null);
  }

  function updateField(key: string, value: string) {
    setSettingsDraft((prev) => ({ ...prev, [key]: value }));
    clearFeedback();
  }

  const settingsInvalid = SETTINGS_FIELDS.some(
    (f) =>
      f.kind === 'url' &&
      (settingsDraft[f.key] || '').trim() !== '' &&
      !youtubeIdFromUrl(settingsDraft[f.key] || ''),
  );

  const hasSettingsChanges = SETTINGS_FIELDS.some(
    (f) => (settingsDraft[f.key] || '').trim() !== (settingsApi.settings[f.key] || '').trim(),
  );

  async function saveSettings() {
    clearFeedback();
    setSettingsSaving(true);
    const values: Record<string, string> = {};
    for (const f of SETTINGS_FIELDS) values[f.key] = (settingsDraft[f.key] || '').trim();
    const ok = await settingsApi.handleSaveSettings(values);
    setSettingsSaving(false);
    if (ok) {
      setFeedback({ kind: 'ok', text: t.settingsSaved });
      feedbackTimerRef.current = setTimeout(() => {
        setFeedback(null);
        feedbackTimerRef.current = null;
      }, SAVED_FEEDBACK_MS);
    } else {
      setFeedback({ kind: 'err', text: t.settingsSaveFailed });
    }
  }

  return (
    <div className="settingsSection">
      <div className="settingsBlock">
        <h3>{t.settingsGeneralTitle}</h3>
        <div className="settingsFields">
          {SETTINGS_FIELDS.map((f) => (
            <div className="settingsField" key={f.key}>
              <label className="settingsLabel" htmlFor={`setting-${f.key}`}>
                {t[f.labelKey]}
              </label>
              <p className="settingsHint">{t[f.hintKey]}</p>
              {f.kind === 'url' ? (
                <input
                  id={`setting-${f.key}`}
                  value={settingsDraft[f.key] || ''}
                  onChange={(e) => updateField(f.key, e.target.value)}
                  placeholder={f.placeholder}
                />
              ) : f.kind === 'currency' ? (
                <select
                  id={`setting-${f.key}`}
                  className="settingsCurrencySelect"
                  value={settingsDraft[f.key] || 'USD'}
                  onChange={(e) => updateField(f.key, e.target.value)}
                >
                  {SITE_CURRENCIES.map((code) => (
                    <option key={code} value={code}>
                      {t[CURRENCY_LABEL_KEY[code]]}
                    </option>
                  ))}
                </select>
              ) : f.kind === 'pageSize' ? (
                <select
                  id={`setting-${f.key}`}
                  className="settingsCurrencySelect"
                  value={settingsDraft[f.key] || '24'}
                  onChange={(e) => updateField(f.key, e.target.value)}
                >
                  {GALLERY_PAGE_SIZE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt === '0' ? t.settingsPageSizeAll : opt}
                    </option>
                  ))}
                </select>
              ) : f.kind === 'idleTimeout' ? (
                <select
                  id={`setting-${f.key}`}
                  className="settingsCurrencySelect"
                  value={settingsDraft[f.key] || '30'}
                  onChange={(e) => updateField(f.key, e.target.value)}
                >
                  {SESSION_IDLE_TIMEOUT_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt === '0'
                        ? t.settingsIdleTimeoutOff
                        : t.settingsIdleTimeoutMinutes(opt)}
                    </option>
                  ))}
                </select>
              ) : (
                <textarea
                  id={`setting-${f.key}`}
                  rows={4}
                  value={settingsDraft[f.key] || ''}
                  onChange={(e) => updateField(f.key, e.target.value)}
                  placeholder={f.placeholder}
                />
              )}
              {f.kind === 'url' &&
                f.invalidKey &&
                (settingsDraft[f.key] || '').trim() !== '' &&
                !youtubeIdFromUrl(settingsDraft[f.key] || '') && (
                  <p className="settingsError">{t[f.invalidKey]}</p>
                )}
            </div>
          ))}
        </div>
        <div className="settingsFooter">
          <button
            type="button"
            className="settingsSaveBtn"
            disabled={settingsSaving || settingsInvalid || !hasSettingsChanges}
            onClick={() => void saveSettings()}
          >
            {settingsSaving && <span className="btnSpinner" />}
            <span>{t.settingsSave}</span>
          </button>
          {feedback && (
            <span
              className={`settingsMsg ${feedback.kind === 'ok' ? 'ok' : 'err'}`}
              role="status"
              aria-live="polite"
            >
              {feedback.kind === 'ok' && <IcoCheck />}
              <span>{feedback.text}</span>
            </span>
          )}
        </div>
      </div>
      <VocabularySection t={t} vocabularyApi={vocabularyApi} />
    </div>
  );
}
