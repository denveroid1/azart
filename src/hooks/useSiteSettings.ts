// Настройки сайта: загрузка и сохранение. Выделено из useWorks (12.9).
// Владеет только settings + settingsLoadError + handleSaveSettings.
// Загрузка настроек идёт вместе с галереей (loadWorks в useWorks):
// отдельный запрос за настройками не делается, результат загрузки
// useWorks передаёт сюда через applyLoaded.
import { useCallback, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../supabaseClient.ts';
import { DEFAULT_SETTINGS, SETTINGS_FIELDS, parseSettings, type SiteSettings } from '../settings.ts';
import { reportError } from '../errors.ts';

export function useSiteSettings() {
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [settingsLoadError, setSettingsLoadError] = useState<string | null>(null);

  // Принимает результат загрузки настроек из loadWorks:
  // при ошибке показываем её и не трогаем прежние настройки.
  const applyLoaded = useCallback((next: SiteSettings, error: string | null) => {
    if (error) {
      reportError(error, 'loadWorks settings');
      setSettingsLoadError(error);
    } else {
      setSettingsLoadError(null);
      setSettings(next);
    }
  }, []);

  async function handleSaveSettings(values: Record<string, string>): Promise<boolean> {
    if (!isSupabaseConfigured || !supabase) return false;
    const rows = SETTINGS_FIELDS.map((f) => ({ key: f.key, value: values[f.key] || '' }));
    const { error } = await supabase.from('site_settings').upsert(rows, { onConflict: 'key' });
    if (error) {
      reportError(error, 'saveSettings');
      return false;
    }
    setSettings(parseSettings(rows));
    return true;
  }

  return { settings, settingsLoadError, applyLoaded, handleSaveSettings };
}

export type SiteSettingsState = ReturnType<typeof useSiteSettings>;
