import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import BreedArticle from '@/components/BreedArticle';
import { BREED_LAYING_RATES } from '@/data/breedLayingRates';
import { longformPages } from '@/data/honsraserContent';

it('links every breed guide to the flock planner with a breed the planner can select', () => {
  const breeds = Object.values(longformPages).filter(page => page.breedName);
  expect(breeds.length).toBeGreaterThan(20);
  for (const page of breeds) {
    const ras = renderToStaticMarkup(<BreedArticle page={page} />).match(/flockplanerare\?ras=([^"]+)"/)?.[1];
    expect(BREED_LAYING_RATES.some(b => b.breed.toLowerCase() === decodeURIComponent(ras ?? '')), page.slug).toBe(true);
  }
});
