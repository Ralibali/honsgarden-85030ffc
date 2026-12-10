import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { type AffiliateProduct } from '@/data/affiliateProducts';
import { mapDatabaseProduct } from '@/lib/affiliateCatalog';

const ALLOWED_CATEGORIES: readonly string[] = [
  'vatten', 'foder', 'vaerme', 'hus', 'klackning', 'staengsel', 'redskap', 'tillskott', 'startset',
];

function normalizeCategory(c?: string | null): AffiliateProduct['category'] {
  return (ALLOWED_CATEGORIES.includes(c ?? '') ? c : 'redskap') as AffiliateProduct['category'];
}

export { skuFromTrackingUrl } from '@/lib/affiliateCatalog';

/**
 * Hämtar aktiva produkter i lager från affiliate_products (DB-katalogen som
 * feed-synken fyller). Mappar till samma form som AFFILIATE_PRODUCTS.
 */
export function useAffiliateProducts(enabled = true) {
  return useQuery({
    queryKey: ['affiliate-products-db'],
    enabled,
    queryFn: async (): Promise<AffiliateProduct[]> => {
      const { data, error } = await supabase
        .from('affiliate_products')
        .select(
          'id, external_id, name, price, price_original, image_url, image_urls, product_url, affiliate_url, category, in_stock, is_active, last_scraped_at, affiliate_advertisers(slug, name)',
        )
        .eq('is_active', true)
        .eq('in_stock', true)
        .limit(500);
      if (error) throw error;

      return (data ?? []).flatMap((row): AffiliateProduct[] => {
        const product = mapDatabaseProduct(row);
        if (!product || !product.inStock) return [];
        return [{
          ...product,
          id: product.externalId ?? product.id,
          category: normalizeCategory(product.category),
          priceOriginal: product.priceOriginal ?? undefined,
        }];
      });
    },
    staleTime: 10 * 60_000,
  });
}

/** En tom eller otillgänglig katalog ska inte återuppliva gamla produktpriser. */
export function useCatalog(enabled = true): AffiliateProduct[] {
  const { data } = useAffiliateProducts(enabled);
  return useMemo(() => data ?? [], [data]);
}

/** Map från SKU → live-produkt (för att overlaya färskt pris/lager på den statiska listan). */
export function useLiveBySku(enabled = true): Map<string, AffiliateProduct> {
  const { data } = useAffiliateProducts(enabled);
  return useMemo(() => new Map((data ?? []).map((p) => [p.id, p])), [data]);
}

/** Heltal ur prissträng "1 175 kr" → 1175 (för rea-jämförelse). */
export function priceToNumber(price: string | null | undefined): number | null {
  if (!price) return null;
  const digits = price.replace(/[^\d]/g, '');
  return digits ? Number(digits) : null;
}
