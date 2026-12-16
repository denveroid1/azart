import { useEffect, useState } from 'react';
import type { SiteSettingsState } from '@/data/settings/useSiteSettings.ts';
import { SETTINGS_FIELDS } from '@/data/settings/settings.ts';
import { youtubeIdFromUrl } from '@/shared/lib/youtube.ts';
import type { Texts } from '@/shared/i18n/i18n.ts';
import type { VocabularyState } from '@/data/vocabulary/useVocabulary.ts';
import VocabularySection from './VocabularySection.tsx';

// Settings tab: draft values, YouTube URL validation, and saving.
// All local tab state lives here, not in AdminPanel.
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
  return (
    <div className="settingsSection">
      {SETTINGS_FIELDS.map((f) => (
        <div className="settingsBlock" key={f.key}>
          <h3>{t[f.labelKey]}</h3>
          <p className="settingsHint">{t[f.hintKey]}</p>
          {f.kind === 'url' ? (
            <input
              value={settingsDraft[f.key] || ''}
              onChange={(e) => {
                setSettingsDraft((prev) => ({ ...prev, [f.key]: e.target.value }));
                setSettingsMsg('');
              }}
              placeholder={f.placeholder}
            />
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
      <div className="settingsActions">
        <button
          className="btnDark"
          disabled={settingsSaving || settingsInvalid}
          onClick={async () => {
            setSettingsSaving(true);
            const values: Record<string, string> = {};
            for (const f of SETTINGS_FIELDS) values[f.key] = (settingsDraft[f.key] || '').trim();
            const ok = await settingsApi.handleSaveSettings(values);
            setSettingsSaving(false);
            setSettingsMsg(ok ? t.settingsSaved : t.settingsSaveFailed);
          }}
        >
          {t.settingsSave}
        </button>
        {settingsMsg && <span className="settingsMsg">{settingsMsg}</span>}
      </div>
      <VocabularySection t={t} vocabularyApi={vocabularyApi} />
    </div>
  );
}
