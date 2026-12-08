export const EGG_LOG_ENTRY = '/app/eggs?log=1';
const OAUTH_ENTRY_KEY = 'honsgarden_egg_log_oauth';

// Redirect providers return to the configured /app callback. Keep the user's
// choice only in this tab, while a provider sign-in is in progress.
export function rememberEggLogOAuth(requested: boolean) {
  try {
    if (requested) sessionStorage.setItem(OAUTH_ENTRY_KEY, String(Date.now()));
    else sessionStorage.removeItem(OAUTH_ENTRY_KEY);
  } catch { /* Standard app entry remains available without browser storage. */ }
}

export function hasEggLogOAuth(): boolean {
  try {
    const started = Number(sessionStorage.getItem(OAUTH_ENTRY_KEY));
    const age = Date.now() - started;
    return started > 0 && age >= 0 && age < 30 * 60_000;
  } catch { return false; }
}
