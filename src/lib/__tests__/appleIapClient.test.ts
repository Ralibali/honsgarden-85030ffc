import { beforeEach, describe, expect, it, vi } from 'vitest';
import { APPLE_IAP_PRODUCTS } from '../appleIap';
import { loadStoreKitProducts, restoreStoreKitTransactions, syncAppleTransactions } from '../appleIapClient';

const store = vi.hoisted(() => ({ products: vi.fn(), restore: vi.fn(), purchases: vi.fn(), invoke: vi.fn() }));
vi.mock('@/lib/nativePlatform', () => ({ isNativeIos: () => true }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: store.invoke } } }));
vi.mock('@capgo/native-purchases', () => ({
  PURCHASE_TYPE: { SUBS: 'subs' },
  NativePurchases: { getProducts: store.products, restorePurchases: store.restore, getPurchases: store.purchases },
}));

const account = 'deafbeef-1234-4156-a345-123456abcdef';
const active = {
  productIdentifier: APPLE_IAP_PRODUCTS.monthly,
  appAccountToken: account.toUpperCase(),
  jwsRepresentation: 'signed-current',
};

describe('StoreKit catalogue', () => {
  it('requests the two subscription IDs, accepting only known products with localized prices', async () => {
    store.products.mockResolvedValueOnce({ products: [
      { identifier: APPLE_IAP_PRODUCTS.yearly, priceString: ' ' },
      { identifier: 'other.yearly', priceString: '$19' },
      { identifier: APPLE_IAP_PRODUCTS.monthly, priceString: '€4,99' },
    ] });
    expect(await loadStoreKitProducts()).toEqual([expect.objectContaining({ priceString: '€4,99', plan: 'monthly' })]);
    expect(store.products).toHaveBeenCalledWith({
      productType: 'subs', productIdentifiers: ['se.honsgarden.plus.monthly', 'se.honsgarden.plus.yearly'],
    });
  });

  it('only asks for the missing product on the second lookup', async () => {
    store.products.mockResolvedValueOnce({ products: [
      { identifier: APPLE_IAP_PRODUCTS.monthly, priceString: '39 kr' },
      { identifier: APPLE_IAP_PRODUCTS.yearly, priceString: '299 kr' },
    ] });
    expect(await loadStoreKitProducts(['yearly'])).toEqual([expect.objectContaining({ plan: 'yearly' })]);
    expect(store.products).toHaveBeenLastCalledWith({ productType: 'subs', productIdentifiers: [APPLE_IAP_PRODUCTS.yearly] });
  });
});

describe('Restore Hönsgården Plus on iOS', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    store.restore.mockResolvedValue(undefined);
  });

  it('requests current entitlements even after more than 20 renewals', async () => {
    const history = Array.from({ length: 25 }, (_, i) => ({ ...active, jwsRepresentation: 'old-' + i }));
    store.purchases.mockImplementation(({ onlyCurrentEntitlements }) => ({
      purchases: onlyCurrentEntitlements ? [active] : [...history, active],
    }));
    expect(await restoreStoreKitTransactions(account)).toEqual(['signed-current']);
    expect(store.purchases).toHaveBeenCalledWith({
      productType: 'subs', onlyCurrentEntitlements: true, appAccountToken: account.toUpperCase(),
    });
    expect(store.restore).toHaveBeenCalledOnce();
  });

  it('keeps only distinct signed Plus purchases for the current account', async () => {
    store.purchases.mockResolvedValue({ purchases: [
      active, active,
      { ...active, productIdentifier: APPLE_IAP_PRODUCTS.yearly, appAccountToken: account, jwsRepresentation: 'year' },
      { ...active, productIdentifier: 'other', jwsRepresentation: 'unrelated' },
      { ...active, appAccountToken: null, jwsRepresentation: 'unbound' },
      { ...active, appAccountToken: 'another-account', jwsRepresentation: 'other-account' },
      { ...active, jwsRepresentation: ' ' }, { ...active, jwsRepresentation: null },
    ] });
    expect(await restoreStoreKitTransactions(account)).toEqual(['signed-current', 'year']);
  });

  it('does not open StoreKit without an account or treat a failed sync as success', async () => {
    expect(await restoreStoreKitTransactions('')).toEqual([]);
    expect(store.restore).not.toHaveBeenCalled();
    store.restore.mockRejectedValueOnce(new Error('offline'));
    await expect(restoreStoreKitTransactions(account)).rejects.toThrow('offline');
    expect(store.purchases).not.toHaveBeenCalled();
  });

  it('keeps server verification authoritative', async () => {
    store.invoke.mockResolvedValue({ data: null, error: new Error('unavailable') });
    await expect(syncAppleTransactions(['signed-current'])).rejects.toThrow(/bekräftas/);
    expect(store.invoke).toHaveBeenCalledWith('verify-apple-subscription', {
      body: { transactions: [{ jws: 'signed-current' }] },
    });
  });
});
