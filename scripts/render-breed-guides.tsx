import { renderToStaticMarkup } from 'react-dom/server';
import FeedCostCalculator from '../src/components/FeedCostCalculator';
import HatchCalendar from '../src/components/tools/HatchCalendar';
import BreedArticle from '../src/components/BreedArticle';
import { longformPages, type LongformPage } from '../src/data/honsraserContent';
import { subjectImage } from '../src/lib/breedImage';
import { shopPlacementForPath, renderContextualShopPlacementHtml } from '../src/lib/contextualShopPlacements.mjs';
import { renderDigitalGuidePlacement } from '../src/lib/digitalGuidePlacements.mjs';

export function renderBreedGuide(page: LongformPage) {
  const placement = shopPlacementForPath(page.path);
  const article = renderToStaticMarkup(<BreedArticle page={page} />);
  return '<main id="main-content" tabindex="-1">' + article
    + (placement ? renderContextualShopPlacementHtml(placement) : '') + renderDigitalGuidePlacement('breed') + '</main>';
}

export function renderBreedGuides() {
  return Object.values(longformPages).map(page => ({
    page, body: renderBreedGuide(page), image: subjectImage(page.slug),
  }));
}

export function renderFeedCalculator() {
  return renderToStaticMarkup(<FeedCostCalculator />);
}

export function renderHatchCalendar() {
  return renderToStaticMarkup(<HatchCalendar />);
}
