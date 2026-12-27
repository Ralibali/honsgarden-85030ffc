import type { ComponentType, ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import i18next from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import Prices from '../src/pages/Prices';
import SaljaAgg from '../src/pages/SaljaAgg';
import About from '../src/pages/About';
import Integritet from '../src/pages/Integritet';
import Terms from '../src/pages/Terms';
import LandingNavbar from '../src/components/LandingNavbar';
import LandingFooter from '../src/components/LandingFooter';
import LandingHomeContent from '../src/components/landing/LandingHomeContent';
import svFooter from '../src/i18n/locales/sv/footer.json';
import svAbout from '../src/i18n/locales/sv/about.json';
import EggCalculator from '../src/pages/EggCalculator';
import StartCostCalculator from '../src/pages/StartCostCalculator';
import AggReglerVagvisare from '../src/pages/AggReglerVagvisare';
import ToolIndex from '../src/pages/ToolIndex';
import HatchTools from '../src/pages/HatchTools';
import HatchCalculator from '../src/pages/HatchCalculator';

export { homeFaqs } from '../src/data/homeFaqs';

/**
 * The public tool pages and the landing navigation as React renders them,
 * for the prerendered HTML of honsgarden.se. The browser replaces this markup
 * when the app starts (createRoot), so it only matters before JavaScript runs.
 */
export const PUBLIC_TOOL_PAGES: Record<string, ComponentType> = {
  '/verktyg': ToolIndex,
  '/verktyg/klackningsprotokoll': () => <HatchTools tool="klackningsprotokoll" />,
  '/verktyg/klackningsprocent': () => <HatchTools tool="klackningsprocent" />,
  '/verktyg/kostnad-per-kyckling': () => <HatchTools tool="kostnad-per-kyckling" />,
  '/verktyg/slaktskapskontroll': () => <HatchTools tool="slaktskapskontroll" />,
  '/verktyg/kyckling-vecka-for-vecka': () => <HatchTools tool="kyckling-vecka-for-vecka" />,
  '/verktyg/aggkalkylator': EggCalculator,
  '/verktyg/vad-kostar-hons': StartCostCalculator,
  '/verktyg/aggregler-vagvisare': AggReglerVagvisare,
  '/verktyg/klackningskalkylator': HatchCalculator,
};

/**
 * Two differences between the server and honsgarden.se in a browser:
 * - Animated elements start hidden (opacity 0) until JavaScript runs them.
 * - brandName() cannot read the host without `window` and falls back to the
 *   international name "Honsgarden". This build is for honsgarden.se.
 */
export function forSwedishSite(html: string): string {
  return html
    .replace(/ style="opacity:0(?:;transform:[^"]*)?"/g, '')
    .replace(/\bHonsgarden\b/g, 'Hönsgården');
}

function render(path: string, element: ReactElement): string {
  return forSwedishSite(renderToStaticMarkup(<StaticRouter location={path}>{element}</StaticRouter>));
}

export function renderPublicTools(): Record<string, string> {
  const i18n = swedishPublicTranslations();
  return Object.fromEntries(Object.entries(PUBLIC_TOOL_PAGES).map(([path, Page]) => [
    path, render(path, <I18nextProvider i18n={i18n}><Page /></I18nextProvider>),
  ]));
}

function swedishPublicTranslations() {
  const instance = i18next.createInstance();
  void instance.use(initReactI18next).init({
    lng: 'sv',
    fallbackLng: 'sv',
    ns: ['footer', 'about'],
    defaultNS: 'footer',
    resources: { sv: { footer: svFooter, about: svAbout } },
    interpolation: { escapeValue: false },
    initAsync: false,
  });
  return instance;
}

/** Render navigation for its route; the homepage has its own visual variant. */
export function renderLandingNavigation(path = '/'): { navbar: string; footer: string } {
  return {
    navbar: render(path, <LandingNavbar />),
    footer: render(path, <I18nextProvider i18n={swedishPublicTranslations()}><LandingFooter /></I18nextProvider>),
  };
}

export function renderPublicPrices(): string {
  return render('/priser', <I18nextProvider i18n={swedishPublicTranslations()}><Prices /></I18nextProvider>);
}

/** Keep the operator, contact details and product explanation available without JavaScript. */
export function renderPublicAbout(): string {
  return render('/om-oss', <I18nextProvider i18n={swedishPublicTranslations()}><About region="se" /></I18nextProvider>);
}

/** Use the public sales guide and a static footer without loading the interactive tools. */
export function renderPublicEggSales(): string {
  return render('/salja-agg', (
    <I18nextProvider i18n={swedishPublicTranslations()}>
      <SaljaAgg />
      <LandingFooter />
    </I18nextProvider>
  ));
}

/** Render the same home content before the client starts, including its single preview. */
export function renderHomeIntroduction(): string {
  return render('/', <LandingHomeContent />);
}

/** Reuse the in-app policy and terms for clients that cannot execute JavaScript. */
export function renderStorePolicies(): Record<string, string> {
  const policies = { '/integritet': Integritet, '/terms': Terms };
  return Object.fromEntries(Object.entries(policies).map(([path, Page]) => [
    path,
    render(path, <I18nextProvider i18n={swedishPublicTranslations()}><main id="main-content"><Page /></main></I18nextProvider>),
  ]));
}
