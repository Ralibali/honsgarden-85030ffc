import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { HomeBrandMark } from '@/components/LandingNavbar';
import FarmPhoto from '@/components/landing/FarmPhoto';
import NewsletterSignup from '@/components/NewsletterSignup';
import { brandName } from '@/lib/brand';

interface FooterLink {
  labelKey: string;
  href: string;
}

const columns: { titleKey: string; links: FooterLink[] }[] = [
  {
    titleKey: 'columns.product',
    links: [
      { labelKey: 'links.all_features', href: '/#funktioner' },
      { labelKey: 'links.pricing', href: '/priser' },
      { labelKey: 'links.app_for_owners', href: '/app-for-honsagare' },
      { labelKey: 'links.digital_egg_log', href: '/agglogg' },
      { labelKey: 'links.chicken_calendar', href: '/honskalender' },
      { labelKey: 'links.feed_cost', href: '/foderkostnad-hons' },
      { labelKey: 'links.hatching_calendar', href: '/klackningskalender' },
      { labelKey: 'links.sell_eggs_agda', href: '/salja-agg' },
    ],
  },
  {
    titleKey: 'columns.guides',
    links: [
      { labelKey: 'links.chicken_egg_guides', href: '/blogg' },
      { labelKey: 'links.breeds', href: '/honsraser-lista' },
      { labelKey: 'links.egg_calculator', href: '/verktyg/aggkalkylator' },
      { labelKey: 'links.how_many_eggs', href: '/blogg/hur-manga-agg-lagger-en-hona' },
      { labelKey: 'links.beginner_guide', href: '/blogg/skaffa-hons-nyborjare' },
    ],
  },
  {
    titleKey: 'columns.in_app',
    links: [
      { labelKey: 'links.dashboard', href: '/app' },
      { labelKey: 'links.agda_shop', href: '/app/egg-sales' },
      { labelKey: 'links.community', href: '/funktioner/community' },
      { labelKey: 'links.weather', href: '/funktioner/vader' },
      { labelKey: 'links.feedback', href: '/app/feedback' },
      { labelKey: 'links.premium', href: '/app/premium' },
    ],
  },
  {
    titleKey: 'columns.support',
    links: [
      { labelKey: 'links.contact', href: 'mailto:info@auroramedia.se' },
      { labelKey: 'links.about', href: '/om-oss' },
      { labelKey: 'links.privacy', href: '/integritet' },
      { labelKey: 'links.terms', href: '/terms' },
    ],
  },
];

export default function LandingFooter() {
  const { t, i18n } = useTranslation('footer');
  const withdrawal = <a href="/terms#angra-avtal">{i18n?.language?.startsWith('en') ? 'Withdraw from Premium' : 'Ångra Premium'}</a>;
  const { pathname } = useLocation();
  const brand = brandName();

  function trackHomeFooterCta() {
    void import('@/lib/analytics').then(({ trackEvent }) =>
      trackEvent('CTA Register Clicked', { source: 'landing_final_cta' }),
    );
  }

  if (pathname === '/') {
    return (
      <footer data-landing-footer className="hg-home-footer">
        <FarmPhoto placement="footer" />
        <div className="hg-home-footer__inner">
          <h2 className="hg-home-footer__headline">Börja följa din flock — idag.</h2>
          <div className="hg-home-footer__actions">
            <a href="/login?mode=register&source=landing_final_cta" onClick={trackHomeFooterCta} className="hg-home-footer__button hg-home-footer__button--lilac">Skapa konto gratis</a>
            <a href="/demo" className="hg-home-footer__button">Prova demoflocken</a>
          </div>

          <a href="/" className="hg-home-footer__brand"><HomeBrandMark />{brand}</a>
          <nav aria-label="Sidfotsnavigation" className="hg-home-footer__links">
            <a href="/#funktioner">Funktioner</a>
            <a href="/agglogg">{t('links.digital_egg_log')}</a>
            <a href="/salja-agg">Agdas äggbod</a>
            {import.meta.env.VITE_AURORA_BUTIK === 'true' && <a href="/butik">Butik</a>}
            <a href="/priser">{t('links.pricing')}</a>
            <a href="/blogg">Blogg & guider</a>
          </nav>

          <section aria-labelledby="home-newsletter-heading" className="hg-home-footer__newsletter">
            <h2 id="home-newsletter-heading">{t('newsletter')}</h2>
            <NewsletterSignup variant="inline" />
          </section>

          <div className="hg-home-footer__bottom">
            <nav aria-label="Om Hönsgården och villkor" className="hg-home-footer__legal">
              <a href="/om-oss">{t('links.about')}</a>
              <a href="mailto:info@auroramedia.se">{t('links.contact')}</a>
              <a href="/integritet">{t('links.privacy')}</a>
              {withdrawal}
              <a href="/terms">{t('links.terms')}</a>
            </nav>
            <p>{t('copyright', { year: new Date().getFullYear(), brand })}</p>
          </div>
        </div>
      </footer>
    );
  }

  return (
    <footer data-landing-footer className="relative z-10 border-t border-[#00372d]/20 bg-[#faf4ed] text-[#00372d]">
      <div className="mx-auto max-w-6xl px-5 py-10 sm:px-6 sm:py-14">
        <div className="grid gap-x-8 gap-y-9 lg:grid-cols-[1.15fr_3fr]">
          <a href="/" className="self-start justify-self-start font-serif text-3xl tracking-tight">{brand}</a>
          <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-4 sm:gap-x-6">
            {columns.map((col) => {
              const title = t(col.titleKey);
              return (
                <div key={col.titleKey}>
                  <h2 className="mb-2 text-sm font-semibold">{title}</h2>
                  <nav aria-label={title} className="grid justify-items-start">
                    {col.links.map((link) => (
                      <a
                        key={link.labelKey}
                        href={link.href}
                        className="inline-flex items-center py-1.5 text-sm leading-snug text-[#285248] hover:underline underline-offset-4"
                      >
                        {t(link.labelKey)}
                      </a>
                    ))}
                  </nav>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-6 border-t border-[#00372d]/20 pt-6 sm:mt-10 sm:flex-row sm:items-end sm:justify-between">
          <div className="w-full max-w-md">
            <h2 className="mb-3 text-base font-semibold">{t('newsletter')}</h2>
            <NewsletterSignup variant="inline" />
          </div>
          {withdrawal}
          <p className="text-sm text-[#285248]">{t('copyright', { year: new Date().getFullYear(), brand })}</p>
        </div>
      </div>
    </footer>
  );
}
