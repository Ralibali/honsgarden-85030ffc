import { BRAND_DESCRIPTION } from '@/data/brandDescription.mjs';
import { formatPlanPrice, PLANS } from '@/lib/entitlements';
import { ArrowRight } from 'lucide-react';

function trackHeroCta() {
  void import('@/lib/analytics').then(({ trackEvent }) =>
    trackEvent('CTA Register Clicked', { source: 'landing_hero' }),
  );
}

export default function LandingHeroV3() {
  return (
    <section className="yard-hero yard-wrap" aria-labelledby="hg-hero-heading">
      <picture className="yard-hero-photo">
        <source srcSet="/hero-home.avif" type="image/avif" />
        <source srcSet="/hero-home.webp" type="image/webp" />
        <img
          src="/hero-home.jpg"
          width="1600"
          height="2400"
          alt="En hönsägare håller en höna vid hönshusets dörr."
          {...{ fetchpriority: 'high' }}
          decoding="async"
        />
      </picture>
      <div className="yard-hero-copy">
        <h1 id="hg-hero-heading">
          Lite enklare att ha höns.
          <span>Lite roligare att följa dem.</span>
        </h1>
        <p>{BRAND_DESCRIPTION}</p>
        <div className="yard-hero-actions">
          <a href="/login?mode=register" onClick={trackHeroCta} className="yard-button">
            Kom igång gratis <ArrowRight size={17} aria-hidden="true" />
          </a>
          <a href="/demo" className="yard-demo-link">Prova utan konto</a>
        </div>
        <p className="yard-trial">Prova Plus i 7 dagar utan kort. <a href="/priser" className="underline">
          Därefter väljer du Gratis eller Plus för {formatPlanPrice(PLANS.plus_monthly)} eller {formatPlanPrice(PLANS.plus_yearly)}.
        </a></p>
      </div>
    </section>
  );
}
