import { afterEach, describe, expect, it, vi } from 'vitest';
import { trackEvent, trackFirstHenIfNew, parseAnalyticsSource, ANALYTICS_SOURCES } from '@/lib/analytics';

function mockPlausible() {
  const calls: Array<{ event: string; props?: Record<string, unknown> }> = [];
  window.analyticsEvent = ((event: string, options?: { props?: Record<string, unknown> }) => {
    calls.push({ event, props: options?.props });
  }) as typeof window.analyticsEvent;
  return calls;
}

afterEach(() => {
  delete window.analyticsEvent;
  vi.unstubAllGlobals();
});

describe('V2 funnel event catalog (swarm U)', () => {
  it('sends demo funnel events with low-cardinality props', () => {
    const calls = mockPlausible();
    trackEvent('Demo Opened', { source: 'landing_hero' });
    trackEvent('Demo Feature Used', { feature: 'egg_log' });
    trackEvent('Demo To Signup', { feature: 'agda_preview' });
    expect(calls.map((c) => c.event)).toEqual(['Demo Opened', 'Demo Feature Used', 'Demo To Signup']);
    expect(calls[1].props).toEqual({ feature: 'egg_log' });
  });

  it('tracks diary saves without content or identifiers', () => {
    const calls = mockPlausible();
    trackEvent('Diary Entry Saved', { action: 'create' });
    trackEvent('Diary Entry Saved', { action: 'edit' });
    trackEvent('Demo Feature Used', { feature: 'diary' });
    expect(calls.map((call) => call.props)).toEqual([{ action: 'create' }, { action: 'edit' }, { feature: 'diary' }]);
  });

  it('sends activation funnel events', () => {
    const calls = mockPlausible();
    trackEvent('First Hen Added', { source: 'quick_fab' });
    trackEvent('Onboarding Step Completed', { step: 'first_egg' });
    trackEvent('Onboarding Completed');
    expect(calls).toHaveLength(3);
    expect(calls[2].props).toBeUndefined();
  });

  it('sends push lifecycle events', () => {
    const calls = mockPlausible();
    trackEvent('Push Prompt Shown', { source: 'dashboard' });
    trackEvent('Push Permission Result', { result: 'accepted' });
    trackEvent('Push Subscription Created');
    trackEvent('Notification Clicked', { channel: 'push' });
    expect(calls.map((c) => c.event)).toEqual([
      'Push Prompt Shown',
      'Push Permission Result',
      'Push Subscription Created',
      'Notification Clicked',
    ]);
  });

  it('sends premium gate, seasonal, referral and marketplace events', () => {
    const calls = mockPlausible();
    trackEvent('Plus Gate Shown', { feature: 'agda' });
    trackEvent('Plus Gate Clicked', { feature: 'agda' });
    trackEvent('Seasonal Mode Changed', { mode: 'winter' });
    trackEvent('Referral Link Shared');
    trackEvent('Referral Signup');
    trackEvent('Marketplace Listing Created');
    trackEvent('Marketplace Contact Clicked');
    trackEvent('Outbound Clicked', { program: 'granngarden', page: '/blogg/kopa-hons' });
    expect(calls).toHaveLength(8);
    expect(calls[7]).toEqual({
      event: 'Outbound Clicked',
      props: { program: 'granngarden', page: '/blogg/kopa-hons' },
    });
  });

  it('drops empty/undefined props instead of sending noise', () => {
    const calls = mockPlausible();
    trackEvent('Demo Feature Used', { feature: undefined });
    expect(calls[0].props).toBeUndefined();
  });

  it('never sends events from excluded internal paths', () => {
    const calls = mockPlausible();
    const original = window.location;
    // jsdom tillåter inte att vi skriver location direkt – stubba via defineProperty
    Object.defineProperty(window, 'location', {
      value: { ...original, pathname: '/app/admin' },
      configurable: true,
    });
    trackEvent('Demo Opened');
    expect(calls).toHaveLength(0);
    Object.defineProperty(window, 'location', { value: original, configurable: true });
  });

  it('fails silently when plausible is not loaded', () => {
    expect(() => trackEvent('Demo Opened')).not.toThrow();
  });
});

describe('aktiveringskedjan signup → första hönan (swarm G)', () => {
  it('skickar onboarding-stegen i funnelns ordning', () => {
    const calls = mockPlausible();
    trackEvent('Onboarding Step Completed', { step: 'welcome' });
    trackEvent('Onboarding Step Completed', { step: 'first_hen' });
    trackEvent('Onboarding Step Completed', { step: 'first_egg' });
    trackEvent('Onboarding Step Completed', { step: 'completed' });
    trackEvent('Onboarding Completed');
    expect(calls.map((c) => c.props?.step ?? c.event)).toEqual([
      'welcome', 'first_hen', 'first_egg', 'completed', 'Onboarding Completed',
    ]);
  });

  it('trackFirstHenIfNew skickar bara en gång per enhet', () => {
    localStorage.clear();
    const calls = mockPlausible();
    trackFirstHenIfNew('onboarding');
    trackFirstHenIfNew('hens_page');
    expect(calls).toHaveLength(1);
    expect(calls[0].event).toBe('First Hen Added');
    expect(calls[0].props).toEqual({ source: 'onboarding' });
  });

  it('onboarding och hens_page är giltiga source-värden i runtime-listan', () => {
    expect(ANALYTICS_SOURCES).toContain('onboarding');
    expect(ANALYTICS_SOURCES).toContain('hens_page');
  });
  it('retains known internal signup placements and rejects arbitrary query content', () => {
    for (const source of ['tool', 'ai_pitch', 'ort_page', 'ort_page_cta', 'landing_preview']) {
      expect(parseAnalyticsSource(source)).toBe(source);
    }
    expect(parseAnalyticsSource('private@example.test')).toBe('signup_form');
    expect(parseAnalyticsSource('untrusted free text')).toBe('signup_form');
  });
});
