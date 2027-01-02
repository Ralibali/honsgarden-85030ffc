// One short-lived calculation per tab. Keep amounts out of URLs and analytics.
const key = 'honsgarden_feed_diary_draft_v1';
const maxAge = 15 * 60_000;

export function prepareFeedDraft(description: string): string | null {
  try {
    const id = crypto.randomUUID();
    sessionStorage.setItem(key, JSON.stringify({ id, description, createdAt: Date.now() }));
    return '/app/dagbok?write=1&foder=' + id;
  } catch {
    return null;
  }
}

export function readFeedDraft(id: string | null): string | null {
  if (!id) return null;
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || 'null');
    if (value?.id !== id || !Number.isFinite(value.createdAt) || typeof value.description !== 'string'
      || !value.description.trim() || value.description.length > 1000) return null;
    const age = Date.now() - value.createdAt;
    return age >= 0 && age <= maxAge ? value.description : null;
  } catch {
    return null;
  }
}

export function clearFeedDraft(id: string | null) {
  try {
    if (id && JSON.parse(sessionStorage.getItem(key) || 'null')?.id === id) sessionStorage.removeItem(key);
  } catch { /* The draft is optional. */ }
}
