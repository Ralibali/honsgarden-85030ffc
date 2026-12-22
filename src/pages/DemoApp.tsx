import { useEffect, useMemo, useState } from 'react';
// Appens stilar laddas med appen – publika sidor slipper dem (se styles/app-shell.css).
import '@/styles/app-shell.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, House } from 'lucide-react';
import { useSeo } from '@/hooks/useSeo';
import { DemoAuthProvider } from '@/hooks/useAuth';
import { installDemoShim, uninstallDemoShim } from '@/lib/demoShim';
import { trackDemoNavigation } from '@/lib/demoHandoff';
import { parseShareSource, type ShareSource } from '@/lib/recapShare';
import {
  DEMO_DESCRIPTION,
  DEMO_DOCUMENT_TITLE,
  DEMO_PATH,
} from '@/lib/prerenderTopicPages';
import DashboardV3 from '@/pages/DashboardV3';
import Diary from '@/pages/Diary';

const DEMO_USER_ID = 'demo-user';

/** Trattmätning: klick på registrerings-CTA i demon = explicit överlämning. */
function trackDemoCta(shareSource: ShareSource | null) {
  void import('@/lib/analytics').then(({ trackEvent }) => {
    const source = shareSource ?? 'demo_banner';
    trackEvent('CTA Register Clicked', { source });
    trackEvent('Demo To Signup', { source });
  });
}

/** Förhindra att onboarding-guide, checklista och dagsmodal täcker demon. */
function suppressOneTimeOverlays() {
  try {
    localStorage.setItem(`honsgarden-onboarding-done-${DEMO_USER_ID}`, '1');
    localStorage.setItem(`honsgarden-onboarding-checklist-dismissed-${DEMO_USER_ID}`, '1');
    localStorage.setItem(`u:${DEMO_USER_ID}:daily-summary-date`, new Date().toDateString());
  } catch {
    // Privat surfning – då får modalerna visas, inget kraschar.
  }
}

/**
 * /demo – den RIKTIGA produkten (samma dashboard som inloggade ser)
 * driven av fiktiv data från demogården "Lillgården". Inget sparas,
 * inget konto behövs.
 */
export default function DemoApp() {
  const [params] = useSearchParams();
  const diary = params.get('view') === 'diary';
  const shareSource = parseShareSource(params.get('source'));
  useSeo({
    title: DEMO_DOCUMENT_TITLE,
    description: DEMO_DESCRIPTION,
    path: DEMO_PATH,
    noindex: true,
  });

  useEffect(() => {
    document.documentElement.classList.add('honsgarden-view');
    return () => document.documentElement.classList.remove('honsgarden-view');
  }, []);

  // Egen isolerad cache för demon – påverkar aldrig den riktiga appens data.
  const queryClient = useMemo(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false },
        },
      }),
    [],
  );

  // Kör INNAN dashboarden renderas: dölj engångs-modalerna.
  useMemo(suppressOneTimeOverlays, []);

  // Shimmen måste installeras SYNKRONISKT före första renderingen (annars hinner
  // dashboardens queries anropa det riktiga API:et), och återställas vid unmount.
  const [uninstall] = useState(() => installDemoShim(queryClient));
  void uninstall;
  useEffect(() => {
    installDemoShim(queryClient); // no-op om redan installerad (StrictMode-säkert)
    return () => uninstallDemoShim();
  }, [queryClient]);

  // Funnel: Demo Opened → Demo Feature Used → Demo To Signup.
  useEffect(() => {
    let analytics: typeof import('@/lib/analytics') | null = null;
    void import('@/lib/analytics').then((mod) => {
      analytics = mod;
      mod.trackEvent('Demo Opened', shareSource ? { source: shareSource } : {});
    });
    return trackDemoNavigation({
      onFeatureUsed: (feature) => analytics?.trackEvent('Demo Feature Used', { feature }),
      onHandoff: () => analytics?.trackEvent('Demo To Signup', shareSource ? { source: shareSource } : {}),
    });
  }, [shareSource]);

  return (
    <DemoAuthProvider>
      <QueryClientProvider client={queryClient}>
        <div className="honsgarden-app-shell hg-app-demo">
          <header className="hg-app-demo__header">
            <a href="/" className="hg-app-demo__brand" aria-label="Hönsgården, till startsidan"><ArrowLeft size={17} aria-hidden="true" />Hönsgården</a>
            <p className="hg-app-demo__label">Lillgården · Exempeldata som återställs</p>
            <a href={`/login?mode=register${shareSource ? `&source=${shareSource}` : ''}`} className="hg-app-demo__join" onClick={() => trackDemoCta(shareSource)}>Skapa konto gratis</a>
          </header>
          <main id="main-content" tabIndex={-1} className="hg-app-demo__main">
            <nav aria-label="Prova appen" className="hg-app-demo__nav">
              <Link to={`/demo${shareSource ? `?source=${shareSource}` : ''}`} aria-current={!diary ? 'page' : undefined}><House size={16} aria-hidden="true" />Idag</Link>
              <Link to={`/demo?view=diary${shareSource ? `&source=${shareSource}` : ''}`} aria-current={diary ? 'page' : undefined}><BookOpen size={16} aria-hidden="true" />Dagbok</Link>
            </nav>
            {diary ? <Diary demo /> : <DashboardV3 demo />}
          </main>
        </div>
      </QueryClientProvider>
    </DemoAuthProvider>
  );
}
