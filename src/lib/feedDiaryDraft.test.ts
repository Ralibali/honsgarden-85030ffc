import { afterEach, expect, it, vi } from 'vitest';
import { loginDestination } from './authDestination';
import { clearFeedDraft, prepareFeedDraft, readFeedDraft } from './feedDiaryDraft';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  sessionStorage.clear();
});

it('keeps the estimate out of the login URL and only restores the latest matching draft', () => {
  const path = prepareFeedDraft('172,50 kr och 100 ägg')!;
  expect(loginDestination(new URLSearchParams({ returnTo: path }))).toBe(path);
  expect(path).toMatch(/^\/app\/dagbok\?write=1&foder=[a-f0-9-]+$/);
  const id = new URL(path, location.origin).searchParams.get('foder');
  expect(readFeedDraft(id)).toBe('172,50 kr och 100 ägg');
  expect(readFeedDraft('other')).toBeNull();
  const next = new URL(prepareFeedDraft('Nytt utkast')!, location.origin).searchParams.get('foder');
  clearFeedDraft(id);
  expect(readFeedDraft(id)).toBeNull();
  expect(readFeedDraft(next)).toBe('Nytt utkast');
  clearFeedDraft(next);
  expect(readFeedDraft(next)).toBeNull();
});

it('discards stale calculations and fails safely when tab storage is unavailable', () => {
  vi.useFakeTimers();
  const path = prepareFeedDraft('Foder')!;
  const id = new URL(path, location.origin).searchParams.get('foder');
  vi.advanceTimersByTime(16 * 60_000);
  expect(readFeedDraft(id)).toBeNull();
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  expect(prepareFeedDraft('Foder')).toBeNull();
});
