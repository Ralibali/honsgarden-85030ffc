import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const click = { advertiser: 'p-lindberg', source: 'product_box' as const, product_id: 'p1', href: 'https://do.p-lindberg.se/t/t?a=1&email=private@example.com#secret' };
const consentKey = 'honsgarden_ga4_consent_v2';

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('VITE_SUPABASE_URL', 'https://project.supabase.co');
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'public-test-key');
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }));
  localStorage.clear();
  sessionStorage.clear();
  history.replaceState({}, '', '/blogg/vattenautomat-hons');
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

function allow() { localStorage.setItem(consentKey, JSON.stringify({ version: 2, analytics: true, updatedAt: new Date().toISOString() })); }

describe('affiliate measurement respects consent', () => {
  it('sends and stores no session before consent, then strips URL queries from measurements', async () => {
    const tracker = await import('@/lib/affiliateTracking');
    tracker.trackAffiliateClick(click);
    tracker.trackAffiliateImpression(click);
    expect(fetch).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('hg_aff_session')).toBeNull();
    allow();
    tracker.trackAffiliateClick(click);
    expect(fetch).toHaveBeenCalledTimes(1);
    const [, options] = vi.mocked(fetch).mock.calls[0];
    const body = JSON.parse(String(options?.body));
    expect(body.href).toBe('https://do.p-lindberg.se/t/t');
    expect(body).not.toHaveProperty('user_agent');
    expect(JSON.stringify(body)).not.toContain('private@example.com');
  });

  it('skips private paths and stops on consent withdrawal', async () => {
    const tracker = await import('@/lib/affiliateTracking');
    allow();
    history.replaceState({}, '', '/app/flock/private-id');
    tracker.trackAffiliateClick(click);
    expect(fetch).not.toHaveBeenCalled();
    history.replaceState({}, '', '/blogg/test');
    tracker.trackAffiliateImpression(click);
    tracker.trackAffiliateImpression(click);
    expect(fetch).toHaveBeenCalledTimes(1);
    localStorage.removeItem(consentKey);
    tracker.trackAffiliateClick(click);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem('hg_aff_session')).toBeNull();
  });
});
