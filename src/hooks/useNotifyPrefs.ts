import { useEffect, useState } from 'react';
import { loadNotifyPrefs, NotifyPrefs } from '../utils/notifications';

/** The stored reminder preferences, following changes made anywhere (the opt-in sheet, Settings) */
export const useNotifyPrefs = () => {
  const [prefs, setPrefs] = useState<NotifyPrefs>(loadNotifyPrefs);
  useEffect(() => {
    const sync = () => setPrefs(loadNotifyPrefs());
    window.addEventListener('trackah-notify-prefs', sync);
    return () => window.removeEventListener('trackah-notify-prefs', sync);
  }, []);
  return prefs;
};
