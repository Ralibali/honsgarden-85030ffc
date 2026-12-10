// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { authenticateCronRequest } from '../../supabase/functions/_shared/cron-auth';
import { affiliateFeedRequestAllowed, affiliateFeedRequestSlug } from '../../supabase/functions/sync-affiliate-feed/request';

const endpoint = 'https://functions.example/sync-affiliate-feed';
// Test-only fixtures. Production environment values are never read by these tests.
function environment(values: Record<string, string> = {}) {
  vi.stubGlobal('Deno', { env: { get: (name: string) => values[name] } });
}
afterEach(() => vi.unstubAllGlobals());

describe('affiliate importer cron authorization', () => {
  it.each(['Authorization', 'x-cron-secret'])('preserves the configured legacy %s credential', header => {
    environment({ CRON_SECRET: 'legacy-test-fixture' });
    const request = new Request(endpoint, { headers: { [header]: header === 'Authorization' ? 'Bearer legacy-test-fixture' : 'legacy-test-fixture' } });
    expect(affiliateFeedRequestAllowed(request)).toBe(true);
  });

  it.each(['current-test-fixture', 'previous-test-fixture'])('accepts a managed current or rotating credential: %s', token => {
    environment({ LOVABLE_CRON_SECRET: 'current-test-fixture', LOVABLE_CRON_SECRET_PREVIOUS: 'previous-test-fixture' });
    const request = new Request(endpoint, { headers: { Authorization: `Bearer ${token}` } });
    expect(authenticateCronRequest(request)).toBeNull();
    expect(affiliateFeedRequestAllowed(request)).toBe(true);
  });

  it.each(['', 'Bearer wrong-test-fixture', 'Bearer current-test-fixture,extra', 'current-test-fixture'])('rejects missing, incorrect or malformed managed credentials', authorization => {
    environment({ LOVABLE_CRON_SECRET: 'current-test-fixture' });
    const request = new Request(endpoint, { headers: { Authorization: authorization } });
    expect(authenticateCronRequest(request)?.status).toBe(401);
    expect(affiliateFeedRequestAllowed(request)).toBe(false);
  });

  it('does not mistake the managed configuration error Response for authorization', () => {
    environment({ LOVABLE_CRON_SECRET_PREVIOUS: 'previous-test-fixture' });
    const request = new Request(endpoint, { headers: { Authorization: 'Bearer previous-test-fixture' } });
    expect(authenticateCronRequest(request)?.status).toBe(500);
    expect(affiliateFeedRequestAllowed(request)).toBe(false);
  });
});

describe('scheduled affiliate merchant selection', () => {
  it('preserves query-string precedence over the managed JSON body', async () => {
    const request = new Request(`${endpoint}?slug=p-lindberg`, { method: 'POST', body: JSON.stringify({ slug: 'bonden' }) });
    expect(await affiliateFeedRequestSlug(request)).toBe('p-lindberg');
  });

  it('accepts the validated merchant in the managed JSON body', async () => {
    const request = new Request(endpoint, { method: 'POST', body: JSON.stringify({ slug: 'p-lindberg' }) });
    expect(await affiliateFeedRequestSlug(request)).toBe('p-lindberg');
  });

  it.each(['', 'not json', JSON.stringify({ slug: '../bonden' }), JSON.stringify({ slug: 123 }), JSON.stringify({ slug: 'a'.repeat(65) })])('does not select a merchant from invalid JSON/body slug', async body => {
    expect(await affiliateFeedRequestSlug(new Request(endpoint, { method: 'POST', body }))).toBeNull();
  });

  it('preserves the existing no-slug full-sync request', async () => {
    expect(await affiliateFeedRequestSlug(new Request(endpoint))).toBeNull();
  });
});
