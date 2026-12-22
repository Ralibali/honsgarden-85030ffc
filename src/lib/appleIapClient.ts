import { APPLE_IAP_PRODUCT_IDS, APPLE_IAP_PRODUCTS, planFromProductId, type AppleIapPlan } from '@/lib/appleIap';
import { isNativeIos } from '@/lib/nativePlatform';
import { supabase } from '@/integrations/supabase/client';

export type StoreKitProduct = {
  id: string;
  plan: AppleIapPlan;
  title: string;
  description: string;
  priceString: string;
};

async function loadPlugin() {
  const mod = await import('@capgo/native-purchases');
  return mod;
}

export async function isIosBillingAvailable(): Promise<boolean> {
  if (!isNativeIos()) return false;
  try {
    const { NativePurchases } = await loadPlugin();
    const { isBillingSupported } = await NativePurchases.isBillingSupported();
    return !!isBillingSupported;
  } catch {
    return false;
  }
}

export async function loadStoreKitProducts(plans?: readonly AppleIapPlan[]): Promise<StoreKitProduct[]> {
  if (!isNativeIos() || plans?.length === 0) return [];
  const productIdentifiers = plans ? plans.map(plan => APPLE_IAP_PRODUCTS[plan]) : [...APPLE_IAP_PRODUCT_IDS];
  const { NativePurchases, PURCHASE_TYPE } = await loadPlugin();
  const { products } = await NativePurchases.getProducts({
    productIdentifiers,
    productType: PURCHASE_TYPE.SUBS,
  });
  return (products ?? [])
    .map((product) => {
      const plan = planFromProductId(product.identifier);
      if (!plan || !productIdentifiers.some(id => id === product.identifier) || !product.priceString?.trim()) return null;
      return {
        id: product.identifier,
        plan,
        title: product.title,
        description: product.description,
        priceString: product.priceString,
      } satisfies StoreKitProduct;
    })
    .filter((product): product is StoreKitProduct => !!product);
}

export async function purchaseStoreKitPlan(plan: AppleIapPlan, userId: string): Promise<string> {
  const { NativePurchases, PURCHASE_TYPE } = await loadPlugin();
  const result = await NativePurchases.purchaseProduct({
    productIdentifier: APPLE_IAP_PRODUCTS[plan],
    productType: PURCHASE_TYPE.SUBS,
    appAccountToken: userId,
  });
  const jws = result.jwsRepresentation;
  if (!jws) throw new Error('StoreKit returned no signed transaction');
  return jws;
}

export async function restoreStoreKitTransactions(userId: string): Promise<string[]> {
  if (!userId || !isNativeIos()) return [];
  // The iOS plugin compares UUID.uuidString case-sensitively.
  const appAccountToken = userId.toUpperCase();
  const { NativePurchases, PURCHASE_TYPE } = await loadPlugin();
  await NativePurchases.restorePurchases();
  const { purchases } = await NativePurchases.getPurchases({
    productType: PURCHASE_TYPE.SUBS,
    // History includes every renewal. The verifier accepts up to 20 signed transactions.
    onlyCurrentEntitlements: true,
    appAccountToken,
  });
  const signed = new Set<string>();
  for (const purchase of purchases ?? []) {
    if (!planFromProductId(purchase.productIdentifier)) continue;
    if (purchase.appAccountToken?.toUpperCase() !== appAccountToken) continue;
    const jws = purchase.jwsRepresentation;
    if (typeof jws === 'string' && jws.trim()) signed.add(jws);
  }
  return [...signed];
}

export async function openAppStoreSubscriptions(): Promise<void> {
  const { NativePurchases } = await loadPlugin();
  await NativePurchases.manageSubscriptions();
}

export async function syncAppleTransactions(jwsList: string[]): Promise<{
  subscribed: boolean;
  subscription_end: string | null;
}> {
  const { data, error } = await supabase.functions.invoke('verify-apple-subscription', {
    body: { transactions: jwsList.map((jws) => ({ jws })) },
  });
  if (error) {
    const response = 'context' in error && error.context instanceof Response ? error.context : null;
    const details = await response?.json().catch(() => null);
    throw new Error(details?.message || 'Köpet kunde inte bekräftas just nu. Försök återställa köpet igen.');
  }
  if (data?.error) throw new Error(data.message || data.error);
  return {
    subscribed: !!data?.subscribed,
    subscription_end: data?.subscription_end ?? null,
  };
}
