import { beforeEach, describe, expect, it, vi } from 'vitest';
import { waitFor } from '@testing-library/react';
import { clearPendingAuthDestination, rememberAuthDestination } from '../authDestination';

const mocks = vi.hoisted(() => ({
  exchange: vi.fn(), close: vi.fn(), callback: null as null | ((event: { url: string }) => void),
}));
vi.mock('@/lib/nativePlatform', () => ({ isNativeAndroid: () => false, isNativePlatform: () => true }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { exchangeCodeForSession: mocks.exchange } } }));
vi.mock('@capacitor/app', () => ({ App: {
  addListener: async (_name: string, callback: (event: { url: string }) => void) => { mocks.callback = callback; return { remove: vi.fn() }; },
  getLaunchUrl: async () => undefined,
} }));
vi.mock('@capacitor/browser', () => ({ Browser: { close: mocks.close } }));

beforeEach(() => {
  vi.resetModules();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/login');
  mocks.close.mockResolvedValue(undefined);
  mocks.exchange.mockImplementation(async () => {
    // Login may react to SIGNED_IN before the native browser finishes closing.
    clearPendingAuthDestination();
    return { data: { session: { access_token: 'fixture' } }, error: null };
  });
});

describe('native callback destination', () => {
  it('retains the requested app view across auth and browser-close events', async () => {
    rememberAuthDestination('/app/hens?create=hen');
    const { initializeNativeAuth } = await import('../nativeAuth');
    await initializeNativeAuth();
    mocks.callback!({ url: 'se.honsgarden.app://auth/callback?code=fixture-code' });
    await waitFor(() => expect(window.location.pathname + window.location.search).toBe('/app/hens?create=hen'));
  });

  it('always routes recovery to the password form', async () => {
    rememberAuthDestination('/app/hens');
    const { initializeNativeAuth } = await import('../nativeAuth');
    await initializeNativeAuth();
    mocks.callback!({ url: 'se.honsgarden.app://auth/recovery?code=fixture-code' });
    await waitFor(() => expect(window.location.pathname).toBe('/reset-password'));
  });
});
