import { isSpecies, type Species } from '@/lib/hatchSpecies';
import { isIsoDay } from '@/lib/isoDay';

// Registration may use an OAuth redirect. Keep details in this tab, never in URLs or analytics.
const key = 'honsgarden.tool.draft.v1';
export type ToolDraft =
  | { kind: 'diary'; text: string }
  | { kind: 'hatching'; startDate: string; species: Species };

export function storeToolDraft(value: ToolDraft) {
  const id = crypto.randomUUID();
  sessionStorage.setItem(key, JSON.stringify({ id, time: Date.now(), value }));
  return id;
}

export function readToolDraft(id: string | null): ToolDraft | null {
  if (!id) return null;
  try {
    const draft = JSON.parse(sessionStorage.getItem(key) || 'null');
    const age = Date.now() - draft?.time;
    if (draft?.id !== id || !Number.isFinite(age) || age < 0 || age > 30 * 60_000) return null;
    const value = draft.value;
    if (value?.kind === 'diary' && typeof value.text === 'string' && value.text.length <= 5000) return value;
    if (value?.kind === 'hatching' && isIsoDay(value.startDate) && isSpecies(value.species)) return value;
  } catch {
    /* Missing or blocked storage cannot authorise a write. */
  }
  return null;
}

export function discardToolDraft(id: string | null) {
  if (readToolDraft(id)) sessionStorage.removeItem(key);
}
