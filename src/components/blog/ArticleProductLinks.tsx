import { useShowAds } from '@/hooks/useShowAds';
import { articleProducts, articleResourcesFor } from '@/lib/articleResources.mjs';
import type { SmartAffiliateProduct } from '@/lib/smartAffiliate';
import { trackAffiliateClick } from '@/lib/affiliateTracking';
import type { MouseEvent } from 'react';

/** Same opt-out as existing reviewed ads: no product unit before auth/Plus resolves. */
export default function ArticleProductLinks({ slug, catalog }: { slug: string; catalog: SmartAffiliateProduct[] }) {
  const showAds = useShowAds();
  const resources = articleResourcesFor(slug);
  const products = articleProducts(slug, catalog);
  if (!showAds || !resources || !products.length) return null;
  const track = (event: MouseEvent<HTMLAnchorElement>, product: SmartAffiliateProduct) => {
    if (event.defaultPrevented || !((event.type === 'click' && event.button === 0) || (event.type === 'auxclick' && event.button === 1))) return;
    // The existing tracker checks analytics consent before storage or network access.
    trackAffiliateClick({ product_id: product.id, advertiser: product.advertiser, source: 'product_box', slug, href: product.trackingUrl });
  };
  return (
    <aside aria-label="Annons" className="my-7 rounded-lg border border-border bg-card p-4 sm:p-5">
      <p className="text-sm font-semibold text-foreground">Annons · {resources.title}</p>
      <ul className="mt-3 divide-y divide-border">
        {products.map(product => (
          <li key={product.id} className="flex gap-4 py-4 first:pt-1 last:pb-1">
            <img src={product.imageUrl} alt="" width={88} height={88} loading="lazy" decoding="async" onError={event => { event.currentTarget.style.visibility = 'hidden'; }} className="h-[88px] w-[88px] shrink-0 rounded-md bg-white object-contain" />
            <div className="min-w-0">
              <a href={product.trackingUrl} target="_blank" rel="sponsored noopener noreferrer" onClick={event => track(event, product)} onAuxClick={event => track(event, product)} className="inline-flex min-h-11 items-center text-sm font-medium leading-snug text-primary underline underline-offset-4">
                {product.name} hos {product.shop}
              </a>
              {product.price && <p className="text-sm font-semibold text-foreground">Pris {product.price}</p>}
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{product.note}</p>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">Priserna kommer från butikens produktflöde. Se aktuellt pris, lagerstatus och frakt hos butiken. Hönsgården kan få provision om du handlar via länkarna.</p>
    </aside>
  );
}
