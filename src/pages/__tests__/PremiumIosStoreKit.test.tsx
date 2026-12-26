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
  { id: 'se.honsgarden.plus.monthly', plan: 'monthly', title: 'Plus', description: '', priceString: '39 kr' },
  { id: 'se.honsgarden.plus.yearly', plan: 'yearly', title: 'Plus år', description: '', priceString: '299 kr' },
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
  isNativeIos: () => true,
  isNativeAndroid: () => false,
  isNativePlatform: () => true,
}));
vi.mock('@/lib/appleIapClient', () => ({
  isIosBillingAvailable: () => mockBillingSupported(),
  loadStoreKitProducts: (...args: unknown[]) => mockLoadProducts(...args),
  purchaseStoreKitPlan: (...args: unknown[]) => mockPurchase(...args),
  restoreStoreKitTransactions: (...args: unknown[]) => mockRestore(...args),
  syncAppleTransactions: (...args: unknown[]) => mockSync(...args),
  openAppStoreSubscriptions: vi.fn(),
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

describe('Premium – iOS StoreKit', () => {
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

  it('does not start Stripe checkout on iOS and uses StoreKit instead', async () => {
    renderPremium();
    await waitFor(() => expect(screen.getByText('39 kr')).toBeInTheDocument());
    fireEvent.click(screen.getByText(svPremium.plans.monthly.cta));

    await waitFor(() => expect(mockPurchase).toHaveBeenCalledWith('monthly', 'user-1'));
    expect(mockInvoke).not.toHaveBeenCalledWith('create-checkout', expect.anything());
    expect(screen.queryByText(svPremium.trust.stripe)).not.toBeInTheDocument();
    expect(screen.getByText(svPremium.ios.restore)).toBeInTheDocument();
  });

  it('sends the yearly purchase for verification without web checkout', async () => {
    renderPremium();
    await screen.findByText('299 kr');
    fireEvent.click(screen.getByRole('button', { name: svPremium.plans.yearly.cta }));
    await waitFor(() => expect(mockSync).toHaveBeenCalledWith(['signed.jws.token']));
    expect(mockPurchase).toHaveBeenCalledWith('yearly', 'user-1');
    expect(mockInvoke).not.toHaveBeenCalledWith('create-checkout', expect.anything());
  });

  it('restores purchases for the signed-in user and verifies the result', async () => {
    renderPremium();
    await screen.findByText('39 kr');
    fireEvent.click(screen.getByRole('button', { name: svPremium.ios.restore }));
    await waitFor(() => expect(mockSync).toHaveBeenCalledWith(['signed.jws.token']));
    expect(mockRestore).toHaveBeenCalledWith('user-1');
    expect(mockPurchase).not.toHaveBeenCalled();
  });

  it('shows loading text and prevents checkout until Apple supplies a price', () => {
    mockLoadProducts.mockReturnValue(new Promise(() => {}));
    renderPremium();
    expect(screen.getByRole('status')).toHaveTextContent(svPremium.ios.loading_price);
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
    const retry = screen.getByRole('button', { name: svPremium.ios.retry_prices });
    expect(screen.getByRole('status')).toHaveTextContent(svPremium.ios.no_prices);
    expect(screen.queryByText('39 kr')).not.toBeInTheDocument();
    expect(screen.queryByText('299 kr')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: svPremium.plans.monthly.cta })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: svPremium.plans.yearly.cta })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: svPremium.ios.restore })).toBeEnabled();

    await act(async () => { fireEvent.click(retry); });
    expect(screen.getByText('39 kr')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: svPremium.plans.monthly.cta })).toBeEnabled();
    expect(screen.queryByText(svPremium.ios.no_prices)).not.toBeInTheDocument();
    expect(mockPurchase).not.toHaveBeenCalled();
  });

  it('shows only the priced plan when the other price is blank', async () => {
    vi.useFakeTimers();
    mockLoadProducts.mockResolvedValue([products[0], { ...products[1], priceString: ' ' }]);
    renderPremium();
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
    expect(screen.getByRole('button', { name: svPremium.plans.monthly.cta })).toBeEnabled();
    expect(screen.queryByRole('button', { name: svPremium.plans.yearly.cta })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(svPremium.ios.products_unavailable);
    expect(screen.getByRole('button', { name: svPremium.ios.retry_prices })).toBeEnabled();
  });

  it('stops after two stalled lookups and ignores late results after a manual retry', async () => {
    vi.useFakeTimers();
    let finishOldRequest!: (value: typeof products) => void;
    const stalled = new Promise((resolve) => { finishOldRequest = resolve; });
    mockLoadProducts.mockReturnValueOnce(stalled).mockReturnValueOnce(stalled);
    renderPremium();
    await act(async () => { await vi.advanceTimersByTimeAsync(11_000); });
    expect(mockLoadProducts).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('status')).toHaveTextContent(svPremium.ios.no_prices);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: svPremium.ios.retry_prices })); });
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
    expect(mockLoadProducts).toHaveBeenLastCalledWith(['yearly']);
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

  it('refreshes missing prices on reconnect but never replays a transaction', async () => {
    vi.useFakeTimers();
    mockLoadProducts.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    renderPremium();
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
    await act(async () => { window.dispatchEvent(new Event('online')); });
    expect(screen.getByText('299 kr')).toBeInTheDocument();
    await act(async () => { window.dispatchEvent(new Event('online')); });
    expect(mockLoadProducts).toHaveBeenCalledTimes(3);
    expect(mockPurchase).not.toHaveBeenCalled();
    expect(mockRestore).not.toHaveBeenCalled();
  });
});
