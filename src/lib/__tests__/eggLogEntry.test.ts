import { afterEach, expect, it, vi } from 'vitest';
import { hasEggLogOAuth, rememberEggLogOAuth } from '../eggLogEntry';

afterEach(() => {
  sessionStorage.clear();
  vi.useRealTimers();
});

it('remembers an explicit choice only until the OAuth return, another login, or expiry', () => {
  vi.useFakeTimers();
  expect(hasEggLogOAuth()).toBe(false);
  rememberEggLogOAuth(true);
  expect(hasEggLogOAuth()).toBe(true);
  rememberEggLogOAuth(false);
  expect(hasEggLogOAuth()).toBe(false);
  rememberEggLogOAuth(true);
  vi.advanceTimersByTime(30 * 60_000);
  expect(hasEggLogOAuth()).toBe(false);
});
