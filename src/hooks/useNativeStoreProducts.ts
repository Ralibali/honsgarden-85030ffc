import { useEffect, useState } from 'react';
import { isIosBillingAvailable, loadStoreKitProducts, type StoreKitProduct } from '@/lib/appleIapClient';
import { isGoogleBillingAvailable, loadGooglePlayProducts } from '@/lib/googlePlayClient';

type Store = 'ios' | 'android';
const PLANS = ['monthly', 'yearly'] as const;
const LOOKUP_MS = 5_000;
const RETRY_DELAY_MS = 1_000;

// Only read the catalogue here. Purchasing and restoring always require a user action.
export function useNativeStoreProducts(store: Store | null) {
  const [products, setProducts] = useState<StoreKitProduct[]>([]);
  const [loading, setLoading] = useState(!!store);
  const [request, setRequest] = useState(0);

  useEffect(() => {
    if (!store) return;
    let stopped = false;
    let timer: number;
    const prices = new Map<StoreKitProduct['plan'], StoreKitProduct>();
    setLoading(true);
    setProducts([]);

    // Capacitor cannot cancel a store call. Ignore its late answer, including a
    // delayed support check, after timeout, navigation or a manual retry.
    function lookup(retried: boolean) {
      let settled = false;
      const missing = PLANS.filter(plan => !prices.has(plan));
      const finish = (result: StoreKitProduct[]) => {
        if (stopped || settled) return;
        settled = true;
        window.clearTimeout(timer);
        for (const product of result) {
          if (missing.includes(product.plan) && product.priceString?.trim()) {
            prices.set(product.plan, product);
          }
        }
        setProducts([...prices.values()]);
        if (prices.size < PLANS.length && !retried) {
          timer = window.setTimeout(() => lookup(true), RETRY_DELAY_MS);
          return;
        }
        setLoading(false);
      };

      timer = window.setTimeout(() => finish([]), LOOKUP_MS);
      const supported = store === 'ios' ? isIosBillingAvailable() : isGoogleBillingAvailable();
      void supported.then(async available => {
        if (stopped || settled || !available) return [];
        return store === 'ios' ? loadStoreKitProducts(missing) : loadGooglePlayProducts();
      }).then(finish, () => finish([]));
    }

    lookup(false);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [store, request]);

  const incomplete = !!store && products.length < PLANS.length;
  useEffect(() => {
    if (loading || !incomplete) return;
    const refresh = () => setRequest(n => n + 1);
    window.addEventListener('online', refresh);
    return () => window.removeEventListener('online', refresh);
  }, [incomplete, loading]);

  return { products, loading, incomplete, retry: () => setRequest(n => n + 1) };
}
