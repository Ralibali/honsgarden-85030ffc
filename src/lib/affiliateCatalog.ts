import { AFFILIATE_PRODUCTS } from '@/data/affiliateProducts';
import { ADDREVENUE_PRODUCTS } from '@/data/addRevenueProducts';
import { normalizeAffiliateText, type SmartAffiliateProduct } from '@/lib/smartAffiliate';
import { shopMerchantFromHref, SHOP_PROGRAMS } from '@/lib/adtractionShopLinks';
import { isSuitableAutomaticAffiliateProduct } from '../../supabase/functions/_shared/affiliateProductEligibility';

/** AddRevenue advertiser ids (`a=`) from the feeds in affiliate_advertisers. */
const ADDREVENUE_ADVERTISERS: Record<string, string> = { '984666': 'by-benson', '985743': 'dintradgard' };

/**
 * The advertiser relation is not readable with the public key, so DB rows
 * arrive as "unknown". The tracking link names the merchant reliably.
 */
export function advertiserFromTrackingUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const merchant = shopMerchantFromHref(url);
  if (merchant) return merchant;
  try {
    const parsed = new URL(url);
    if (parsed.hostname === 'addrevenue.io' || parsed.hostname.endsWith('.addrevenue.io')) return ADDREVENUE_ADVERTISERS[parsed.searchParams.get('a') ?? ''] ?? null;
    if (parsed.hostname === 'awin1.com' || parsed.hostname.endsWith('.awin1.com')) {
      const merchantId = parsed.searchParams.get('awinmid');
      return merchantId ? `awin-${merchantId}` : 'awin';
    }
  } catch {
    /* not a URL */
  }
  return null;
}

/**
 * Pure catalog logic shared by the blog's product engine
 * (useSmartAffiliateCatalog) and scripts/affiliate-coverage.ts.
 */

/** Plockar ut cupa_sku ur en tracking-URL så vi kan matcha mot DB-katalogens external_id. */
export function skuFromTrackingUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  return url.match(/cupa_sku=([^&]+)/)?.[1] ?? null;
}

const KEYWORD_STOP = new Set(['alla', 'andra', 'bara', 'deluxe', 'eller', 'gardena', 'med', 'och', 'premium', 'produkt', 'set', 'som', 'till', 'trädgård', 'under', 'utan']);

function generatedKeywords(...values: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  return normalizeAffiliateText(values.filter(Boolean).join(' '))
    .split(' ')
    .filter((token) => token.length >= 4 && !KEYWORD_STOP.has(token))
    .filter((token) => {
      if (seen.has(token)) return false;
      seen.add(token);
      return true;
    })
    .slice(0, 24);
}

function legacyCatalog(): SmartAffiliateProduct[] {
  return AFFILIATE_PRODUCTS.map((product) => ({
    ...product,
    externalId: skuFromTrackingUrl(product.trackingUrl) ?? product.id,
    advertiserName: product.advertiser === 'p-lindberg' ? 'P. Lindberg' : 'Bonden.se',
    description: '',
    source: 'static' as const,
  })) as SmartAffiliateProduct[];
}

export const FALLBACK_AFFILIATE_CATALOG: SmartAffiliateProduct[] = [...legacyCatalog(), ...ADDREVENUE_PRODUCTS];

/** Price snapshots older than three days must be checked at the merchant. */
const PRICE_FRESHNESS_MS = 3 * 24 * 60 * 60 * 1000;

function safeWebUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value);
    return /^https?:$/.test(url.protocol) && !url.username && !url.password ? value : '';
  } catch { return ''; }
}

function relationSlug(relation: unknown): string {
  if (Array.isArray(relation)) return (relation[0] as { slug?: string } | undefined)?.slug ?? 'unknown';
  return (relation as { slug?: string } | null)?.slug ?? 'unknown';
}

function relationName(relation: unknown): string | undefined {
  if (Array.isArray(relation)) return (relation[0] as { name?: string } | undefined)?.name;
  return (relation as { name?: string } | null)?.name;
}

export function mapDatabaseProduct(row: Record<string, any>): SmartAffiliateProduct | null {
  if (!isSuitableAutomaticAffiliateProduct(row.name, row.category, row.description, row.short_description)) return null;
  const relation = relationSlug(row.affiliate_advertisers);
  const advertiser = relation !== 'unknown' ? relation : advertiserFromTrackingUrl(row.affiliate_url || row.product_url) ?? 'unknown';
  if (SHOP_PROGRAMS.some((program) => program.merchant === advertiser && program.approved === false)) return null;
  const specs = row.specs && typeof row.specs === 'object' ? row.specs as Record<string, unknown> : {};
  const specKeywords = Array.isArray(specs.keywords) ? specs.keywords.filter((value): value is string => typeof value === 'string') : [];
  const imageUrl = safeWebUrl(row.image_url || row.image_urls?.[0]);
  const trackingUrl = safeWebUrl(row.affiliate_url);
  if (!row.name || !imageUrl || !trackingUrl) return null;
  const priceAge = Date.now() - Date.parse(row.last_scraped_at ?? '');
  const priceIsFresh = Number.isFinite(priceAge) && priceAge >= 0 && priceAge <= PRICE_FRESHNESS_MS;

  return {
    id: String(row.id || `${advertiser}-${row.external_id || row.slug || row.name}`),
    externalId: row.external_id ? String(row.external_id) : undefined,
    advertiser,
    advertiserName: relationName(row.affiliate_advertisers),
    name: String(row.name),
    price: priceIsFresh ? String(row.price || '') : '',
    priceOriginal: priceIsFresh && typeof row.price_original === 'number' ? row.price_original : null,
    imageUrl,
    trackingUrl,
    productUrl: row.product_url || undefined,
    description: row.short_description || row.description || '',
    keywords: specKeywords.length > 0 ? specKeywords : generatedKeywords(row.name, row.short_description, row.description, row.category),
    category: String(row.category || specs.category || 'redskap'),
    inStock: row.is_active !== false && row.in_stock === true,
    source: 'database',
  };
}

function productKey(product: SmartAffiliateProduct): string {
  return `${product.advertiser}:${product.externalId || product.id}`;
}

export function mergeCatalog(databaseProducts: SmartAffiliateProduct[]): SmartAffiliateProduct[] {
  // The database is the source of availability. Static rows only enrich live
  // products; they must never resurrect deleted, disabled or sold-out products.
  const fallbackByKey = new Map(FALLBACK_AFFILIATE_CATALOG.map((product) => [productKey(product), product]));
  const merged = new Map<string, SmartAffiliateProduct>();
  for (const live of databaseProducts) {
    const key = productKey(live);
    const fallback = fallbackByKey.get(key);
    merged.set(key, {
      ...fallback,
      ...live,
      keywords: live.keywords.length > 0 ? live.keywords : fallback?.keywords ?? [],
      description: live.description || fallback?.description || '',
      imageUrl: live.imageUrl || fallback?.imageUrl || '',
      trackingUrl: live.trackingUrl || fallback?.trackingUrl || '',
    });
  }
  return Array.from(merged.values()).filter((product) => product.inStock === true && Boolean(product.imageUrl) && Boolean(product.trackingUrl));
}
