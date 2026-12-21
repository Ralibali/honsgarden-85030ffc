import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { clearPendingAuthDestination, loginDestination, pendingAuthDestination, rememberAuthDestination, safeAppDestination } from '../authDestination';

beforeEach(() => { sessionStorage.clear(); });
afterEach(() => { vi.useRealTimers(); });

describe('safe authentication destinations', () => {
  it('keeps the original app path, query and fragment', () => {
    expect(safeAppDestination('/app/hens?create=hen&flock=one#form')).toBe('/app/hens?create=hen&flock=one#form');
  });

  it.each(['https://outside.test/app', '//outside.test/app', '/\\outside.test/app', '/login', '/application', '/app.evil', '/app/../login', '/app/%2f%2foutside.test', '/app/%252foutside.test', '/app/%5coutside.test', '/app/\nnext', '/app/' + 'a'.repeat(2048)])('rejects unsafe return values: %s', (value) => {
    expect(safeAppDestination(value)).toBeNull();
  });

  it('prioritises explicit selected plans and established tool entry points', () => {
    expect(loginDestination(new URLSearchParams('plan=plus_annual&returnTo=/app/hens'))).toBe('/app/premium?plan=plus_annual&trial=7d');
    expect(loginDestination(new URLSearchParams('plan=free&returnTo=/app/hens'))).toBe('/app');
    expect(loginDestination(new URLSearchParams('next=honspass&returnTo=/app/hens'))).toBe('/honspass');
    expect(loginDestination(new URLSearchParams('next=agglogg'))).toBe('/app/eggs');
    expect(loginDestination(new URLSearchParams('returnTo=https://outside.test'))).toBe('/app');
  });

  it('keeps OAuth context tab-locally for only fifteen minutes', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-09T12:00:00Z'));
    rememberAuthDestination('/app/hens?create=hen');
    expect(pendingAuthDestination()).toBe('/app/hens?create=hen');
    vi.advanceTimersByTime(15 * 60_000 + 1);
    expect(pendingAuthDestination()).toBeNull();
  });

  it('replaces earlier intent and clears it after completion or a default destination', () => {
    rememberAuthDestination('/app/hens');
    rememberAuthDestination('/app/premium?plan=plus_monthly');
    expect(pendingAuthDestination()).toBe('/app/premium?plan=plus_monthly');
    clearPendingAuthDestination();
    expect(pendingAuthDestination()).toBeNull();
    rememberAuthDestination('/honspass');
    rememberAuthDestination('/app');
    expect(pendingAuthDestination()).toBeNull();
  });
});
