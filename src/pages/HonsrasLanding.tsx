import { trackOutboundShopClickFromEvent } from '@/lib/outboundShopClicks';
import { lazy, Suspense, type MouseEvent } from 'react';
import { useParams } from 'react-router-dom';
import { useSeo } from '@/hooks/useSeo';
import { longformPages } from '@/data/honsraserContent';
import { subjectImage } from '@/lib/breedImage';
import { shopPlacementForPath } from '@/lib/contextualShopPlacements';
import { getBreedLayingRate, DEFAULT_BREED_RATE } from '@/data/breedLayingRates';
import BreedArticle from '@/components/BreedArticle';
import LandingNavbar from '@/components/LandingNavbar';
import ContextualShopCta from '@/components/ContextualShopCta';
import DigitalGuideCard from '@/components/blog/DigitalGuideCard';
import NotFound from './NotFound';

const LandingFooter = lazy(() => import('@/components/LandingFooter'));

export default function HonsrasLanding({ slug }: { slug?: string }) {
  const params = useParams<{ slug: string }>();
  const page = longformPages[slug ?? params.slug ?? ''];
  const image = page && subjectImage(page.slug);
  useSeo({
    title: page?.title ?? 'Sidan finns inte',
    description: page?.description ?? '',
    path: page?.path ?? '/honsraser/' + (params.slug ?? ''),
    noindex: !page,
    ogType: 'article',
    ogImage: image?.src,
    ogImageAlt: page?.photoAlt,
    jsonLd: page ? [
      { '@type': 'Article', headline: page.h1, description: page.description, url: 'https://honsgarden.se' + page.path, inLanguage: 'sv-SE' },
      { '@type': 'FAQPage', mainEntity: page.faq.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
    ] : [],
  });
  if (!page) return <NotFound />;
  const placement = shopPlacementForPath(page.path);
  const recordShopClick = (event: MouseEvent) => trackOutboundShopClickFromEvent(event, page.slug);
  const rate = page.breedName && getBreedLayingRate(page.breedName);
  return <>
    <LandingNavbar />
    <main id="main-content" tabIndex={-1} onMouseDownCapture={recordShopClick} onClickCapture={recordShopClick} onContextMenuCapture={recordShopClick} className="min-h-dvh bg-background">
      <BreedArticle page={page}>
        {rate && rate !== DEFAULT_BREED_RATE && <p className="my-6 text-sm text-muted-foreground">Äggloggens riktvärde under värpsäsongen är {rate.min}–{rate.max} ägg per 100 hönor och dag.</p>}
        {placement && <ContextualShopCta path={page.path} placement={placement} />}
        <DigitalGuideCard audience="breed" placement="breed_guide" />
        {!page.breedName && <a className="mt-5 inline-block font-medium text-primary underline" href="/login?mode=register">Skapa konto gratis</a>}
      </BreedArticle>
    </main>
    <Suspense fallback={null}><LandingFooter /></Suspense>
  </>;
}
