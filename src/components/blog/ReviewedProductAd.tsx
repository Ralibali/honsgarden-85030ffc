import { AffiliateLink } from '@/components/AffiliateLink';
import { useShowAds } from '@/hooks/useShowAds';
import { reviewedProductAdForArticle } from '@/lib/reviewedProductAds';

/** An individually checked placement. Keep it out of CMS HTML and the public prerender. */
export default function ReviewedProductAd({ slug }: { slug: string }) {
  const showAds = useShowAds();
  const placement = reviewedProductAdForArticle(slug);
  if (!showAds || !placement) return null;

  return (
    <aside aria-label="Annons" className="my-7 rounded-lg border border-border bg-card p-4 sm:p-5">
      <p className="text-sm font-semibold text-foreground">Annons · {placement.shop}</p>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{placement.body}</p>
      <AffiliateLink
        href={placement.href}
        advertiser={placement.advertiser}
        source="product_box"
        slug={slug}
        className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-primary underline underline-offset-4"
      >
        {placement.label}
      </AffiliateLink>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Hönsgården kan få provision om du handlar via länken.
      </p>
    </aside>
  );
}
