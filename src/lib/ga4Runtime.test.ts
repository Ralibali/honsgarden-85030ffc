import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
const originalPush = history.pushState;
const originalReplace = history.replaceState;
let runtime: typeof import('./ga4Runtime');
const commands = () => (window as unknown as { dataLayer: ArrayLike<unknown>[] }).dataLayer.map(row => Array.from(row));
const events = () => commands().filter(row => row[0] === 'event');
beforeEach(async () => {
  vi.resetModules();
  history.pushState = originalPush;
  history.replaceState = originalReplace;
  history.replaceState({}, '', '/?email=private@example.com#token');
  document.head.querySelectorAll('script').forEach(el => el.remove());
  localStorage.clear();
  sessionStorage.clear();
  delete (window as unknown as { gtag?: unknown }).gtag;
  (window as unknown as { dataLayer: unknown[] }).dataLayer = [];
  runtime = await import('./ga4Runtime');
  runtime.initGa4({ measurementId: 'G-TEST123456', hosts: [location.hostname], excluded: ['/admin','/stay'], consentKey: 'ga-test' });
});
afterEach(() => { history.pushState = originalPush; history.replaceState = originalReplace; });
describe('GA4 transport', () => {
  it('does not load Google or queue any events before consent', () => {
    runtime.sendAnalyticsEvent('Signup Completed', { props: { source: 'landing' } });
    expect(events()).toEqual([]);
    expect(document.querySelector('script[src*="googletagmanager"]')).toBeNull();
  });
  it('attributes registration once to the first public URL across SPA navigation', () => {
    expect(sessionStorage.length).toBe(0);
    history.pushState({}, '', '/login?mode=register');
    runtime.setAnalyticsConsent(true);
    runtime.sendAnalyticsEvent('Signup Completed');
    expect(events().filter(row => row[1] === 'sign_up')).toEqual([
      ['event', 'sign_up', expect.objectContaining({ landing_page: '/' })],
    ]);
    expect(JSON.stringify(events())).not.toContain('private@');
    runtime.setAnalyticsConsent(false);
    expect(sessionStorage.getItem('hg_analytics_landing_v1')).toBeNull();
    history.pushState({}, '', '/honsraser/orpington?token=ignore');
    runtime.setAnalyticsConsent(true);
    history.pushState({}, '', '/login');
    runtime.sendAnalyticsEvent('Signup Completed');
    expect(events().at(-1)?.[2]).toMatchObject({ landing_page: '/honsraser/orpington' });
  });
  it('loads once and sends exactly one pageview per SPA navigation', () => {
    runtime.setAnalyticsConsent(true);
    runtime.setAnalyticsConsent(true);
    runtime.sendAnalyticsEvent('pageview');
    history.pushState({}, '', '/pricing?email=secret@example.com');
    runtime.sendAnalyticsEvent('pageview');
    expect(events().map(row => row[1])).toEqual(['page_view','page_view']);
    expect(document.querySelectorAll('script[src*="googletagmanager"]')).toHaveLength(1);
    expect(JSON.stringify(events())).not.toContain('email=');
    expect(JSON.stringify(events())).not.toContain('token');
  });
  it('blocks internal pageviews and redacts custom-event route context', () => {
    runtime.setAnalyticsConsent(true);
    history.pushState({}, '', '/admin/customers/secret');
    runtime.sendAnalyticsEvent('pageview');
    runtime.sendAnalyticsEvent('Subscription Purchased', { props: { plan: 'plus' } });
    expect(events().filter(row => row[1] === 'page_view')).toHaveLength(1);
    expect(JSON.stringify(events())).not.toContain('/admin');
    expect(events().at(-1)?.[1]).toBe('subscription_purchased');
  });
  it('stops events after revocation and does not replay refused events', () => {
    runtime.setAnalyticsConsent(true);
    runtime.setAnalyticsConsent(false);
    runtime.sendAnalyticsEvent('Signup Completed');
    history.pushState({}, '', '/pricing');
    expect(events()).toHaveLength(1);
    runtime.setAnalyticsConsent(true);
    expect(events().map(row => row[1])).toEqual(['page_view','page_view']);
  });
  it('maps names, filters personal data and preserves allowed funnel properties', () => {
    runtime.setAnalyticsConsent(true);
    runtime.sendAnalyticsEvent('Paid PDF Download', { props: { product: 'mina-forsta-hons', source: 'thank_you', email: 'a@b.se', note: 'a@b.se' } });
    expect(events().at(-1)).toEqual(['event', 'paid_pdf_download', expect.objectContaining({ product: 'mina-forsta-hons', interaction_source: 'thank_you', send_to: 'G-TEST123456' })]);
    expect(JSON.stringify(events())).not.toContain('a@b.se');
  });
  it('keeps internal placement out of traffic attribution and preserves landing UTMs', () => {
    history.replaceState({}, '', '/?utm_source=newsletter&utm_medium=email&utm_campaign=autumn');
    runtime.setAnalyticsConsent(true);
    runtime.sendAnalyticsEvent('Signup Started', { props: {
      source: 'premium_page', medium: 'button', campaign: 'signup_form',
      campaign_source: 'homepage_hero', campaign_name: 'internal_offer',
    } });
    expect(commands().find(row => row[0] === 'config')?.[2]).toMatchObject({
      campaign_source: 'newsletter', campaign_medium: 'email', campaign_name: 'autumn',
      send_page_view: false,
    });
    const payload = events().at(-1)?.[2] as Record<string, unknown>;
    expect(payload).toMatchObject({
      interaction_source: 'premium_page', interaction_medium: 'button',
      interaction_campaign: 'signup_form', interaction_campaign_source: 'homepage_hero',
      interaction_campaign_name: 'internal_offer',
    });
    for (const key of ['source', 'medium', 'campaign', 'campaign_source', 'campaign_name']) {
      expect(payload).not.toHaveProperty(key);
    }
  });
  it('resolves delivery callbacks even when analytics is refused', () => {
    const done = vi.fn();
    runtime.sendAnalyticsEvent('Paid PDF Download', { callback: done });
    expect(done).toHaveBeenCalledOnce();
  });
});
