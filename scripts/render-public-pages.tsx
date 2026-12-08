import type { ComponentType, ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import i18next from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import Prices from '../src/pages/Prices';
import LandingNavbar from '../src/components/LandingNavbar';
import LandingFooter from '../src/components/LandingFooter';
import LandingHeroV3 from '../src/components/landing/LandingHeroV3';
import LandingGuides from '../src/components/landing/LandingGuides';
import svFooter from '../src/i18n/locales/sv/footer.json';
import EggCalculator from '../src/pages/EggCalculator';
import StartCostCalculator from '../src/pages/StartCostCalculator';
import AggReglerVagvisare from '../src/pages/AggReglerVagvisare';
import HatchCalculator from '../src/pages/HatchCalculator';

/**
 * The public tool pages and the landing navigation as React renders them,
 * for the prerendered HTML of honsgarden.se. The browser replaces this markup
 * when the app starts (createRoot), so it only matters before JavaScript runs.
 */
export const PUBLIC_TOOL_PAGES: Record<string, ComponentType> = {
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
  return Object.fromEntries(Object.entries(PUBLIC_TOOL_PAGES).map(([path, Page]) => [path, render(path, <Page />)]));
}

function swedishFooterTranslations() {
  const instance = i18next.createInstance();
  void instance.use(initReactI18next).init({
    lng: 'sv',
    fallbackLng: 'sv',
    ns: ['footer'],
    defaultNS: 'footer',
    resources: { sv: { footer: svFooter } },
    interpolation: { escapeValue: false },
    initAsync: false,
  });
  return instance;
}

/** The menu and footer of the landing page, for the prerendered home page. */
export function renderLandingNavigation(): { navbar: string; footer: string } {
  return {
    navbar: render('/', <LandingNavbar />),
    footer: render('/', <I18nextProvider i18n={swedishFooterTranslations()}><LandingFooter /></I18nextProvider>),
  };
}

export function renderPublicPrices(): string {
  return render('/priser', <I18nextProvider i18n={swedishFooterTranslations()}><Prices /></I18nextProvider>);
}

/** Reuse the visible home introduction before the client starts. */
export function renderHomeIntroduction(): string {
  return render('/', <><LandingHeroV3 /><LandingGuides /></>);
}
