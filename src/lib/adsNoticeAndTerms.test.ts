import { expect, it } from 'vitest';
import { ADS_NOTICE_VERSION, parseAdsConsent } from './metaPixel';
import terms from '../pages/Terms.tsx?raw';

it('requires the current advertising notice for a yes and preserves a previous no', () => {
  const choice = (ads: boolean, notice?: string) =>
    parseAdsConsent(JSON.stringify({ ads, notice, version: 1, updatedAt: new Date().toISOString() }));
  expect(choice(true)).toBeNull();
  expect(choice(true, 'previous')).toBeNull();
  expect(choice(false, 'previous')?.ads).toBe(false);
  expect(choice(false)?.ads).toBe(false);
  expect(choice(true, ADS_NOTICE_VERSION)?.ads).toBe(true);
});

it('preserves the withdrawal right at activation in both versions of the web terms', () => {
  expect(terms).toContain('Aktivering av Premium tar inte bort din ångerrätt');
  expect(terms).toContain('Activating Premium does not end your right of withdrawal');
  expect(terms).not.toContain('11 § p. 11');
});
