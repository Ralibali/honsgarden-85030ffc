import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { readScoped, scopedKey, writeScoped } from '@/lib/userScopedStorage';

export type Theme = 'light' | 'dark';

const CACHE_KEY = 'theme';
const THEME_EVENT = 'honsgarden:theme-change';
type ThemeChange = { userId: string | null; theme: Theme };

function applyTheme(theme: Theme) {
  if (theme === 'dark') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
}

function publishTheme(theme: Theme, userId: string | null) {
  applyTheme(theme);
  window.dispatchEvent(new CustomEvent<ThemeChange>(THEME_EVENT, { detail: { userId, theme } }));
}

/**
 * Per-user theme preference, persisted in profiles.preferences.theme so it
 * follows the user across devices. Also cached in user-scoped localStorage
 * for instant apply on next load (before the profile fetch resolves).
 */
export function useTheme(): {
  theme: Theme;
  setTheme: (t: Theme) => void;
  loaded: boolean;
} {
  const { user } = useAuth();
  const [theme, setThemeState] = useState<Theme>(() => {
    if (typeof document === 'undefined') return 'light';
    return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
  });
  const [loaded, setLoaded] = useState(false);

  // Load preference for the current user
  useEffect(() => {
    let cancelled = false;
    let preferenceChanged = false;
    const userId = user?.id ?? null;
    const receiveTheme = (next: Theme) => {
      preferenceChanged = true;
      applyTheme(next);
      setThemeState(next);
    };
    const onThemeChange = (event: Event) => {
      const detail = (event as CustomEvent<ThemeChange>).detail;
      if (detail?.userId === userId && (detail.theme === 'dark' || detail.theme === 'light')) receiveTheme(detail.theme);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === scopedKey(userId, CACHE_KEY) && (event.newValue === 'dark' || event.newValue === 'light')) receiveTheme(event.newValue);
    };
    window.addEventListener(THEME_EVENT, onThemeChange);
    window.addEventListener('storage', onStorage);

    if (userId) {
      setLoaded(false);
      // 1. Apply user-scoped cached theme immediately
      const cached = readScoped(userId, CACHE_KEY, false);
      if (cached === 'dark' || cached === 'light') {
        applyTheme(cached);
        setThemeState(cached);
      }

      // 2. Hydrate all controls, without replacing a choice made during this fetch.
      void (async () => {
        try {
          const { data } = await supabase
            .from('profiles')
            .select('preferences')
            .eq('user_id', userId)
            .maybeSingle();
          if (cancelled || preferenceChanged) return;
          const prefs = data?.preferences;
          const stored = prefs && typeof prefs === 'object' && !Array.isArray(prefs) ? prefs.theme : undefined;
          if (stored === 'dark' || stored === 'light') {
            writeScoped(userId, CACHE_KEY, stored);
            publishTheme(stored, userId);
          }
        } catch { /* The cached preference remains usable offline. */ }
        finally { if (!cancelled) setLoaded(true); }
      })();
    } else {
      setLoaded(true);
    }

    return () => {
      cancelled = true;
      window.removeEventListener(THEME_EVENT, onThemeChange);
      window.removeEventListener('storage', onStorage);
    };
  }, [user?.id]);

  const setTheme = useCallback(
    (next: Theme) => {
      publishTheme(next, user?.id ?? null);
      setThemeState(next);
      if (!user?.id) return;
      writeScoped(user.id, CACHE_KEY, next);
      // Persist to DB (non-blocking)
      void (async () => {
        const { data } = await supabase
          .from('profiles')
          .select('preferences')
          .eq('user_id', user.id)
          .maybeSingle();
        const stored = data?.preferences;
        const prefs = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
        await supabase.from('profiles').update({ preferences: { ...prefs, theme: next } }).eq('user_id', user.id);
      })().catch(() => { /* Keep the immediate, locally cached preference. */ });
    },
    [user?.id],
  );

  return { theme, setTheme, loaded };
}
