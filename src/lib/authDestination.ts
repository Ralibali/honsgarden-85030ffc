const PENDING_DESTINATION_KEY = 'honsgarden_auth_destination_v1';
const MAX_AGE_MS = 15 * 60_000;
const LOCAL_ORIGIN = 'https://auth-return.invalid';

/** A return parameter may only open an app route, never another website. */
export function safeAppDestination(value: string | null | undefined): string | null {
  if (!value || value.length > 2048 || !value.startsWith('/') || value.startsWith('//') || /[\\\s]/.test(value)) return null;
  if ([...value].some(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)) return null;
  try {
    const url = new URL(value, LOCAL_ORIGIN);
    // Reject encoded separators and double encoding instead of normalising them.
    if (url.origin !== LOCAL_ORIGIN || /%(?:2f|5c|25|0[0-9a-f]|1[0-9a-f]|7f)/i.test(url.pathname)) return null;
    if (url.pathname !== '/app' && !url.pathname.startsWith('/app/')) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

export function loginDestination(params: URLSearchParams): string {
  const plan = params.get('plan');
  if (plan === 'plus_monthly' || plan === 'plus_annual') return `/app/premium?plan=${plan}&trial=7d`;
  if (plan === 'free') return '/app';
  if (params.get('next') === 'flockplan') return '/verktyg/flockplanerare';
  if (params.get('next') === 'honspass') return '/honspass';
  if (params.get('next') === 'agglogg') return '/app/eggs';
  return safeAppDestination(params.get('returnTo')) || '/app';
}

function safePendingDestination(value: unknown): string | null {
  if (value === '/verktyg/flockplanerare' || value === '/honspass') return value;
  return typeof value === 'string' ? safeAppDestination(value) : null;
}

export function clearPendingAuthDestination(): void {
  try { sessionStorage.removeItem(PENDING_DESTINATION_KEY); } catch { /* Storage may be disabled. */ }
}

/** Tab-local only: OAuth keeps its existing /app callback and allowlist. */
export function rememberAuthDestination(destination: string): void {
  const path = safePendingDestination(destination);
  clearPendingAuthDestination();
  if (!path || path === '/app') return;
  try { sessionStorage.setItem(PENDING_DESTINATION_KEY, JSON.stringify({ path, createdAt: Date.now() })); } catch { /* Email login still uses its URL destination. */ }
}

export function pendingAuthDestination(): string | null {
  try {
    const stored = JSON.parse(sessionStorage.getItem(PENDING_DESTINATION_KEY) || 'null');
    if (!stored || typeof stored.createdAt !== 'number') return null;
    const age = Date.now() - stored.createdAt;
    if (age < 0 || age > MAX_AGE_MS) return null;
    return safePendingDestination(stored.path);
  } catch {
    return null;
  }
}
