import { useBottomInset } from '@/hooks/useBottomInset';
import { readPrivacyConsent, storePrivacyConsent } from '@/lib/privacyConsent';
import { setAnalyticsConsent } from '@/lib/ga4Runtime';
import { initMetaPixel, readAdsConsent, storeAdsConsent } from '@/lib/metaPixel';
import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';

const CONSENT_KEY = 'honsgarden_ga4_consent_v2';

export default function CookieConsent() {
  const [visible, setVisible] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [ads, setAds] = useState(false);
  const bannerRef = useBottomInset(visible);

  useEffect(() => {
    initMetaPixel();
    const a = readPrivacyConsent(CONSENT_KEY);
    const m = readAdsConsent();
    setAnalytics(a?.analytics ?? false);
    setAds(m?.ads ?? false);
    if (!a || !m) {
      const t = setTimeout(() => setVisible(true), 1200);
      return () => clearTimeout(t);
    }
  }, []);

  const save = (nextAnalytics: boolean, nextAds: boolean) => {
    storePrivacyConsent(CONSENT_KEY, nextAnalytics);
    setAnalyticsConsent(nextAnalytics);
    storeAdsConsent(nextAds);
    setAnalytics(nextAnalytics);
    setAds(nextAds);
    setShowOptions(false);
    setVisible(false);
  };

  if (!visible) return (
    <div className="flex justify-center border-t bg-background px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
      <button type="button" onClick={() => { setShowOptions(true); setVisible(true); }} className="min-h-11 rounded border px-4 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">Cookieinställningar</button>
    </div>
  );

  return (
    <div ref={bannerRef} data-cookie-consent-banner className="fixed bottom-0 inset-x-0 z-[60] p-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">
      <section aria-labelledby="cookie-banner-heading" className="mx-auto max-h-[80dvh] max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-4 shadow-lg sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <h2 id="cookie-banner-heading" className="font-serif text-lg text-foreground">Cookies på Hönsgården</h2>
          <button
            type="button"
            aria-expanded={showOptions}
            aria-controls="cookie-options"
            onClick={() => setShowOptions(!showOptions)}
            className="min-h-11 shrink-0 text-sm text-foreground underline underline-offset-4"
          >
            {showOptions ? 'Dölj val' : 'Anpassa val'}
          </button>
        </div>
        <p className="text-sm leading-snug text-muted-foreground">
          Vi använder nödvändiga cookies. Du väljer om vi också får mäta besök och annonser.{' '}
          <a href="/integritet" className="text-foreground underline underline-offset-2">Integritetspolicy</a>
        </p>
        <div id="cookie-options" hidden={!showOptions} className="mt-3 border-y border-border py-1">
          <label className="flex min-h-11 items-center gap-3 text-sm text-foreground">
            <input type="checkbox" className="h-4 w-4 shrink-0 accent-primary" checked={analytics} onChange={(event) => setAnalytics(event.target.checked)} />
            Besöksstatistik med Google Analytics 4
          </label>
          <label className="flex min-h-11 items-center gap-3 text-sm text-foreground">
            <input type="checkbox" className="h-4 w-4 shrink-0 accent-primary" checked={ads} onChange={(event) => setAds(event.target.checked)} />
            Mät annonser på Facebook och Instagram med Meta Pixel
          </label>
          <Button onClick={() => save(analytics, ads)} variant="outline" className="my-2 min-h-11 w-full">
            Spara mina val
          </Button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button onClick={() => save(true, true)} variant="outline" className="h-auto min-h-11 whitespace-normal px-2 text-sm">
            Acceptera alla
          </Button>
          <Button onClick={() => save(false, false)} variant="outline" className="h-auto min-h-11 whitespace-normal px-2 text-sm">
            Endast nödvändiga
          </Button>
        </div>
      </section>
    </div>
  );
}
