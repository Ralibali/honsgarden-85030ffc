import { useTranslation } from 'react-i18next';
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
  const { t } = useTranslation('footer');
  const brand = brandName();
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
          <p className="text-sm text-[#285248]">{t('copyright', { year: new Date().getFullYear(), brand })}</p>
        </div>
      </div>
    </footer>
  );
}
