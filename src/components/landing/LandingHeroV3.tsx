import { ArrowRight } from 'lucide-react';
import LandingProductPreview from './LandingProductPreview';

function trackHeroCta() {
  void import('@/lib/analytics').then(({ trackEvent }) =>
    trackEvent('CTA Register Clicked', { source: 'landing_hero' }),
  );
}

function focusPreview() {
  const action = document.querySelector<HTMLElement>('#preview-add-egg:not(:disabled)')
    ?? document.querySelector<HTMLElement>('#prova-honsgarden [role="tab"][data-state="active"]');
  action?.focus({ preventScroll: true });
}

export default function LandingHeroV3() {
  return (
    <>
      <section className="hero-workspace" aria-labelledby="hg-hero-heading">
        <img
          className="hero-farm-photo"
          src="/hero-farm-v2.webp"
          width="720"
          height="335"
          alt="Rött gårdshus med hönsgård i kvällsljus."
          {...{ fetchpriority: 'high' }}
          decoding="async"
        />
        <div className="hero-scrim" aria-hidden="true" />
        <div className="yard-wrap hero-content">
          <div className="hero-intro">
            <h1 id="hg-hero-heading" className="hero-title">Logga dagens ägg.<br />Följ din flock.</h1>
            <p className="hero-lead">Ägglogg, hönsprofiler och dagens sysslor på samma ställe.</p>
            <div className="hero-actions">
              <a href="#prova-honsgarden" className="yard-button" onClick={focusPreview}>Prova direkt <ArrowRight size={17} aria-hidden="true" /></a>
              <a href="/login?mode=register&source=landing_hero" onClick={trackHeroCta} className="yard-button yard-button--cream">Skapa min hönsgård</a>
            </div>
          </div>
        </div>
      </section>
      <LandingProductPreview />
    </>
  );
}
