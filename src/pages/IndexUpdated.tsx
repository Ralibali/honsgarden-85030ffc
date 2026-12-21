import { BRAND_DESCRIPTION } from '@/data/brandDescription.mjs';
import { useLocation } from 'react-router-dom';
import { lazy, Suspense, useEffect } from 'react';
import LandingNavbar from '@/components/LandingNavbar';
import LandingHomeContent from '@/components/landing/LandingHomeContent';
import { homeFaqs } from '@/data/homeFaqs';
import ContextualShopCta from '@/components/ContextualShopCta';
import { useSeo } from '@/hooks/useSeo';

const LandingFooter = lazy(() => import('@/components/LandingFooter'));

export default function IndexUpdated() {
  const { hash } = useLocation();
  useEffect(() => {
    const target = ['#funktioner', '#priser', '#prova-honsgarden', '#vanliga-fragor'].includes(hash) ? hash.slice(1) : null;
    if (target) document.getElementById(target)?.scrollIntoView({ block: 'start' });
  }, [hash]);
  useSeo({
    title: 'Hönsgården – ägglogg, flock, Agdas äggbod och AI',
    description: BRAND_DESCRIPTION,
    path: '/',
    ogImage: 'https://honsgarden.se/blog-images/hens-garden.jpg',
    jsonLd: [
      { '@type': 'SoftwareApplication', name: 'Hönsgården', applicationCategory: 'LifestyleApplication', operatingSystem: 'Web, iOS, Android', description: BRAND_DESCRIPTION, offers: { '@type': 'Offer', price: '0', priceCurrency: 'SEK' } },
      { '@type': 'FAQPage', mainEntity: homeFaqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
    ],
  });

  return (
    <div className="hg-home-v3 hg-public-home">
      <LandingNavbar />
      <main id="main-content" tabIndex={-1}>
        <LandingHomeContent />
        <div className="yard-wrap"><ContextualShopCta path="/" /></div>
      </main>
      <Suspense fallback={null}><LandingFooter /></Suspense>
    </div>
  );
}
