import { useEffect, useState } from 'react';
import type { SiteSettingsState } from '@/data/settings/useSiteSettings.ts';
import { SETTINGS_FIELDS } from '@/data/settings/settings.ts';
import { youtubeIdFromUrl } from '@/shared/lib/youtube.ts';
import type { Texts } from '@/shared/i18n/i18n.ts';
import type { VocabularyState } from '@/data/vocabulary/useVocabulary.ts';
import VocabularySection from './VocabularySection.tsx';

// Settings tab: site video field (with its Save action directly inside the card)
// and the Vocabulary section (styles & tags).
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
  const [settingsMsg, setSettingsMsg] = useState('');

  useEffect(() => {
    setSettingsDraft({ ...settingsApi.settings });
  }, [settingsApi.settings]);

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
    setSettingsSaving(true);
    const values: Record<string, string> = {};
    for (const f of SETTINGS_FIELDS) values[f.key] = (settingsDraft[f.key] || '').trim();
    const ok = await settingsApi.handleSaveSettings(values);
    setSettingsSaving(false);
    setSettingsMsg(ok ? t.settingsSaved : t.settingsSaveFailed);
  }

  return (
    <div className="settingsSection">
      <div className="settingsBlock">
        {SETTINGS_FIELDS.map((f) => (
          <div className="settingsField" key={f.key}>
            <h3>{t[f.labelKey]}</h3>
            <p className="settingsHint">{t[f.hintKey]}</p>
            {f.kind === 'url' ? (
              <div className="settingsInlineRow">
                <input
                  value={settingsDraft[f.key] || ''}
                  onChange={(e) => {
                    setSettingsDraft((prev) => ({ ...prev, [f.key]: e.target.value }));
                    setSettingsMsg('');
                  }}
                  placeholder={f.placeholder}
                />
                <button
                  type="button"
                  className="settingsSaveBtn"
                  disabled={settingsSaving || settingsInvalid || !hasSettingsChanges}
                  onClick={() => void saveSettings()}
                >
                  {settingsSaving && <span className="btnSpinner" />}
                  <span>{t.settingsSave}</span>
                </button>
              </div>
            ) : (
              <textarea
                rows={4}
                value={settingsDraft[f.key] || ''}
                onChange={(e) => {
                  setSettingsDraft((prev) => ({ ...prev, [f.key]: e.target.value }));
                  setSettingsMsg('');
                }}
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
        {settingsMsg && <p className="settingsMsg">{settingsMsg}</p>}
      </div>
      <VocabularySection t={t} vocabularyApi={vocabularyApi} />
    </div>
  );
}
