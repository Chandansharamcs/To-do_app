import { useEffect, useState } from 'react';
import { readJSON, writeJSON } from './lib/store.mjs';
import { WIDGET_SETTINGS_KEY, WIDGET_SETTINGS_EVENT, cleanWidgetSettings } from './lib/widgetSettings.mjs';
const load = () => cleanWidgetSettings(readJSON(WIDGET_SETTINGS_KEY, {}));
export function useWidgetSettings() {
  const [settings, setSettings] = useState(load);
  useEffect(() => { const sync = () => setSettings(load()); window.addEventListener(WIDGET_SETTINGS_EVENT, sync); window.addEventListener('storage', sync); return () => { window.removeEventListener(WIDGET_SETTINGS_EVENT, sync); window.removeEventListener('storage', sync); }; }, []);
  const update = (patch) => { const next = cleanWidgetSettings({ ...load(), ...patch }); writeJSON(WIDGET_SETTINGS_KEY, next, WIDGET_SETTINGS_EVENT); setSettings(next); };
  return [settings, update];
}
