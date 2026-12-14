import { afterEach, describe, expect, it, vi } from 'vitest';
import { initGa4 } from '../ga4Runtime';
import { ADS_CONSENT_KEY, applyAdsConsent, initMetaPixel, trackCompleteRegistration, trackMetaPageView } from '../metaPixel';
import { hasTelemetryConsent } from '../privacyTelemetry';

vi.mock('../nativePlatform', () => ({ isNativeIos: () => true }));

describe('iOS skips optional web analytics and advertising', () => {
  afterEach(() => {
    localStorage.removeItem(ADS_CONSENT_KEY);
    localStorage.removeItem('honsgarden_ga4_consent_v2');
    vi.unstubAllGlobals();
  });

  it('ignores web consent left over from an older app install', () => {
    const updatedAt = new Date().toISOString();
    const consentKey = 'honsgarden_ga4_consent_v2';
    localStorage.setItem(consentKey, JSON.stringify({ version: 2, analytics: true, updatedAt }));
    localStorage.setItem(ADS_CONSENT_KEY, JSON.stringify({ version: 1, ads: true, updatedAt }));
    const fbq = vi.fn();
    vi.stubGlobal('fbq', fbq);
    const originalPush = history.pushState;
    initGa4({ measurementId: 'G-TEST123', hosts: [location.hostname], excluded: [], consentKey });
    initMetaPixel();
    applyAdsConsent(true);
    trackCompleteRegistration();
    trackMetaPageView('/login');
    expect(fbq).not.toHaveBeenCalled();
    expect(hasTelemetryConsent()).toBe(false);
    expect(history.pushState).toBe(originalPush);
    expect(document.querySelector('script[src*="googletagmanager"],script[src*="connect.facebook.net"]')).toBeNull();
  });
});
