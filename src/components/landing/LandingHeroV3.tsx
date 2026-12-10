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
    <section className="hero-workspace" aria-labelledby="hg-hero-heading">
      <div className="yard-wrap hero-grid">
        <div className="hero-intro">
          <p className="hero-eyebrow">Prova utan konto</p>
          <h1 id="hg-hero-heading" className="hero-title">Logga dagens ägg.<br />Följ din flock.</h1>
          <p className="hero-lead">Ägglogg, hönsprofiler och dagens sysslor på samma ställe. Med Agdas äggbod kan du också sälja ditt överskott.</p>
          <div className="hero-actions">
            <a href="#prova-honsgarden" className="yard-button" onClick={focusPreview}>Prova direkt <ArrowRight size={17} aria-hidden="true" /></a>
            <a href="/login?mode=register&source=landing_hero" onClick={trackHeroCta} className="yard-button yard-button--outline">Skapa min hönsgård</a>
          </div>
        </div>

        <LandingProductPreview />

        <div className="hero-farm-card">
          <picture className="hero-farm-photo">
            <source srcSet="/hero-home.avif" type="image/avif" />
            <source srcSet="/hero-home.webp" type="image/webp" />
            <img src="/hero-home.jpg" width="1600" height="2400" alt="En hönsägare håller en höna vid hönshusets dörr." {...{ fetchpriority: 'high' }} decoding="async" />
          </picture>
          <div className="hero-farm-meta">
            <p className="hero-farm-title">Din hönsgård, i mobilen</p>
            <p className="hero-farm-text">För svenska hönsägare. Börja med dagens ägg och fyll på med resten när du behöver det.</p>
            <a href="/demo" className="yard-demo-link">Öppna hela demogården <ArrowRight size={15} aria-hidden="true" /></a>
          </div>
        </div>
      </div>
    </section>
  );
}
