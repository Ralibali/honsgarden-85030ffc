import { forwardRef, MouseEvent, AnchorHTMLAttributes } from 'react';
import { trackAffiliateClick, AffiliateClickSource } from '@/lib/affiliateTracking';

interface Props extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  href: string;
  productId?: string | null;
  bannerId?: string | null;
  advertiser: string;
  source: AffiliateClickSource;
  slug?: string | null;
  sectionTitle?: string | null;
}

/**
 * Wrapper kring `<a>` som loggar ett affiliate-klick innan navigeringen sker.
 * Bevarar alltid sponsored/noopener/noreferrer, även med egna rel-attribut.
 * Räknar aktiveringar (klick, tangentbord och mittenklick), inte musknapp ned
 * eller öppning av snabbmenyn där besökaren kanske inte följer länken.
 */
export const AffiliateLink = forwardRef<HTMLAnchorElement, Props>(function AffiliateLink(
  {
    href,
    productId,
    bannerId,
    advertiser,
    source,
    slug,
    sectionTitle,
    rel,
    target,
    onAuxClick,
    onClick,
    children,
    ...rest
  },
  ref,
) {
  const fire = () => {
    trackAffiliateClick({
      product_id: productId ?? null,
      banner_id: bannerId ?? null,
      advertiser,
      source,
      slug: slug ?? null,
      section_title: sectionTitle ?? null,
      href,
    });
  };

  const handleAuxClick = (e: MouseEvent<HTMLAnchorElement>) => {
    onAuxClick?.(e);
    if (!e.defaultPrevented && e.button === 1) fire();
  };
  const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (!e.defaultPrevented && e.button === 0) fire();
  };
  const safeRel = [...new Set([...(rel?.toLowerCase().split(/\s+/).filter(Boolean) ?? []), 'sponsored', 'noopener', 'noreferrer'])].join(' ');

  return (
    <a
      ref={ref}
      href={href}
      target={target ?? '_blank'}
      rel={safeRel}
      onAuxClick={handleAuxClick}
      onClick={handleClick}
      {...rest}
    >
      {children}
    </a>
  );
});

export default AffiliateLink;
