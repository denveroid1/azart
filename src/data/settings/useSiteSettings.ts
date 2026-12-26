// Site settings: loading and saving. Extracted from useWorks (12.9).
// Owns only settings + settingsLoadError + handleSaveSettings.
// Settings are loaded together with the gallery (loadWorks in useWorks):
// no separate settings request is made; the load result
// is passed here by useWorks through applyLoaded.
import { useCallback, useState } from 'react';
import { isSupabaseConfigured, loadFullSupabase } from '../supabase/publicClient.ts';
import {
  DEFAULT_SETTINGS,
  SETTINGS_FIELDS,
  parseSettings,
  type SiteSettings,
} from '@/data/settings/settings.ts';
import { reportError } from '@/shared/core/errors.ts';

export function useSiteSettings() {
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [settingsLoadError, setSettingsLoadError] = useState<string | null>(null);

  // Accepts the settings load result from loadWorks:
  // on error, display it and leave the previous settings untouched.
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
    if (!isSupabaseConfigured) return false;
    const { supabase } = await loadFullSupabase();
    if (!supabase) return false;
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
