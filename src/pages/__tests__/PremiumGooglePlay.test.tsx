import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Premium from '@/pages/Premium';
import svPremium from '@/i18n/locales/sv/premium.json';

const mockInvoke = vi.fn();
const mockPurchase = vi.fn();
const mockRestore = vi.fn();
const mockSync = vi.fn();
const mockLoadProducts = vi.fn();
const mockBillingSupported = vi.fn();
const products = [
  { id: 'honsgarden_plus', plan: 'monthly', title: 'Plus', description: '', priceString: '39 kr' },
  { id: 'honsgarden_plus', plan: 'yearly', title: 'Plus år', description: '', priceString: '299 kr' },
];

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: (...args: unknown[]) => mockInvoke(...args) } },
}));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }));
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'user-1', premium_type: 'free' }, refreshSubscription: vi.fn() }),
}));
vi.mock('@/hooks/useSeo', () => ({ useSeo: vi.fn() }));
vi.mock('@/hooks/useTracking', () => ({ trackClick: vi.fn() }));
vi.mock('@/lib/analytics', async (importOriginal) => ({ ...await importOriginal<typeof import('@/lib/analytics')>(), trackEvent: vi.fn() }));
vi.mock('@/lib/api', () => ({
  api: {
    getEggs: () => Promise.resolve([]),
    getHens: () => Promise.resolve([]),
  },
}));
vi.mock('@/lib/nativePlatform', () => ({
  isNativeIos: () => false,
  isNativeAndroid: () => true,
  isNativePlatform: () => true,
}));
vi.mock('@/lib/googlePlayClient', () => ({
  isGoogleBillingAvailable: () => mockBillingSupported(),
  loadGooglePlayProducts: () => mockLoadProducts(),
  purchaseGooglePlayPlan: (...args: unknown[]) => mockPurchase(...args),
  restoreGooglePlayTransactions: (...args: unknown[]) => mockRestore(...args),
  syncGooglePlayTransactions: (...args: unknown[]) => mockSync(...args),
  openGooglePlaySubscriptions: vi.fn(),
  GooglePurchasePending: class extends Error {},
}));

function lookup(key: string): unknown {
  return key.split('.').reduce<unknown>((acc, part) => {
    if (acc && typeof acc === 'object' && part in acc) return (acc as Record<string, unknown>)[part];
    return undefined;
  }, svPremium);
}

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: { returnObjects?: boolean; count?: number; brand?: string }) => {
      const value = lookup(key);
      if (opts?.returnObjects) return Array.isArray(value) ? value : [];
      if (typeof value !== 'string') return key;
      return value
        .replace('{{count}}', String(opts?.count ?? ''))
        .replace('{{brand}}', opts?.brand ?? 'Hönsgården');
    },
    i18n: { language: 'sv' },
  }),
}));

function renderPremium() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/app/premium']}>
        <Premium />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Premium – Android Google Play', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockLoadProducts.mockReset().mockResolvedValue(products);
    mockBillingSupported.mockReset().mockResolvedValue(true);
    mockPurchase.mockResolvedValue('signed.jws.token');
    mockRestore.mockResolvedValue(['signed.jws.token']);
    mockSync.mockResolvedValue({ subscribed: true, subscription_end: '2026-09-27T00:00:00.000Z' });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('does not start Stripe checkout on Android and uses Google Play instead', async () => {
    renderPremium();
    await waitFor(() => expect(screen.getByText('39 kr')).toBeInTheDocument());
    fireEvent.click(screen.getByText(svPremium.plans.monthly.cta));

    await waitFor(() => expect(mockPurchase).toHaveBeenCalledWith('monthly', 'user-1'));
    expect(mockInvoke).not.toHaveBeenCalledWith('create-checkout', expect.anything());
    expect(screen.queryByText(svPremium.trust.stripe)).not.toBeInTheDocument();
    expect(screen.getByText(svPremium.android.restore)).toBeInTheDocument();
  });

  it('shows loading text and prevents checkout until Google supplies a price', () => {
    mockLoadProducts.mockReturnValue(new Promise(() => {}));
    renderPremium();
    expect(screen.getByRole('status')).toHaveTextContent(svPremium.android.loading_price);
    expect(screen.queryByText('—')).not.toBeInTheDocument();
    expect(screen.queryByText('39 kr')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: svPremium.plans.monthly.cta })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: svPremium.plans.yearly.cta })).not.toBeInTheDocument();
    expect(mockPurchase).not.toHaveBeenCalled();
  });

  it.each(['empty', 'error', 'unsupported'] as const)('offers a working retry when the catalog stays %s', async (failure) => {
    vi.useFakeTimers();
    if (failure === 'empty') mockLoadProducts.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    if (failure === 'error') mockLoadProducts.mockRejectedValueOnce(new Error('Offline')).mockRejectedValueOnce(new Error('Offline'));
    if (failure === 'unsupported') mockBillingSupported.mockResolvedValueOnce(false).mockResolvedValueOnce(false);
    renderPremium();
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(mockBillingSupported).toHaveBeenCalledTimes(2);
    const retry = screen.getByRole('button', { name: svPremium.android.retry_prices });
    expect(screen.getByRole('status')).toHaveTextContent(svPremium.android.no_prices);
    expect(screen.queryByText('39 kr')).not.toBeInTheDocument();
    expect(screen.queryByText('299 kr')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: svPremium.plans.monthly.cta })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: svPremium.plans.yearly.cta })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: svPremium.android.restore })).toBeEnabled();

    await act(async () => { fireEvent.click(retry); });
    expect(screen.getByText('39 kr')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: svPremium.plans.monthly.cta })).toBeEnabled();
    expect(screen.queryByText(svPremium.android.no_prices)).not.toBeInTheDocument();
    expect(mockPurchase).not.toHaveBeenCalled();
  });

  it('shows only the priced plan when the other price is blank', async () => {
    vi.useFakeTimers();
    mockLoadProducts.mockResolvedValue([products[0], { ...products[1], priceString: ' ' }]);
    renderPremium();
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
    expect(screen.getByRole('button', { name: svPremium.plans.monthly.cta })).toBeEnabled();
    expect(screen.queryByRole('button', { name: svPremium.plans.yearly.cta })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(svPremium.android.products_unavailable);
    expect(screen.getByRole('button', { name: svPremium.android.retry_prices })).toBeEnabled();
  });

  it('stops after two stalled lookups and ignores late results after a manual retry', async () => {
    vi.useFakeTimers();
    let finishOldRequest!: (value: typeof products) => void;
    const stalled = new Promise((resolve) => { finishOldRequest = resolve; });
    mockLoadProducts.mockReturnValueOnce(stalled).mockReturnValueOnce(stalled);
    renderPremium();
    await act(async () => { await vi.advanceTimersByTimeAsync(11_000); });
    expect(mockLoadProducts).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('status')).toHaveTextContent(svPremium.android.no_prices);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: svPremium.android.retry_prices })); });
    expect(screen.getByText('39 kr')).toBeInTheDocument();
    await act(async () => { finishOldRequest([{ ...products[0], priceString: 'old price' }]); });
    expect(screen.getByText('39 kr')).toBeInTheDocument();
    expect(screen.queryByText('old price')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: svPremium.plans.monthly.cta })).toBeEnabled();
  });

  it.each(['empty', 'error', 'stalled'] as const)('recovers automatically when the first store lookup is %s', async (failure) => {
    vi.useFakeTimers();
    if (failure === 'empty') mockLoadProducts.mockResolvedValueOnce([]);
    if (failure === 'error') mockLoadProducts.mockRejectedValueOnce(new Error('offline'));
    if (failure === 'stalled') mockLoadProducts.mockReturnValueOnce(new Promise(() => {}));
    renderPremium();
    await act(async () => { await vi.advanceTimersByTimeAsync(7_000); });
    expect(mockLoadProducts).toHaveBeenCalledTimes(2);
    expect(screen.getByText('39 kr')).toBeInTheDocument();
    expect(screen.getByText('299 kr')).toBeInTheDocument();
    expect(mockPurchase).not.toHaveBeenCalled();
    expect(mockRestore).not.toHaveBeenCalled();
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it('fills only the missing plan without losing the first price or counting duplicates', async () => {
    vi.useFakeTimers();
    mockLoadProducts.mockResolvedValueOnce([products[0], products[0]]).mockResolvedValueOnce([products[1]]);
    renderPremium();
    await act(async () => {});
    expect(screen.getByText('39 kr')).toBeInTheDocument();
    expect(screen.queryByText('299 kr')).not.toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
    expect(screen.getByText('39 kr')).toBeInTheDocument();
    expect(screen.getByText('299 kr')).toBeInTheDocument();
    expect(mockLoadProducts).toHaveBeenCalledTimes(2);
  });

  it('stops a scheduled retry on unmount', async () => {
    vi.useFakeTimers();
    mockLoadProducts.mockResolvedValueOnce([]);
    const view = renderPremium();
    await act(async () => {});
    view.unmount();
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(mockLoadProducts).toHaveBeenCalledTimes(1);
  });
});
