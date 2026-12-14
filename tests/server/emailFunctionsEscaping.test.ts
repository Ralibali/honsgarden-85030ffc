// @vitest-environment node
// Runs each email edge function with hostile text in every field that a user
// can write, captures every email it sends, and checks that the text arrives
// escaped.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ESCAPED, HOSTILE, SERVICE_KEY, hostileRow, loadFunction, type Email } from './edgeFunctionHarness';

const cronRequest = (body?: unknown) => new Request('https://test.invalid/fn', {
  method: 'POST',
  headers: { Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
});
const tomorrow = () => new Date(Date.now() + 86_400_000).toISOString();

function expectEscaped(emails: Email[]) {
  expect(emails.length).toBeGreaterThan(0);
  for (const email of emails) {
    expect(email.html).not.toContain('<img src=x');
    expect(email.html).not.toContain('"&\'');
    expect(email.html).toContain(ESCAPED);
  }
}

beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'log').mockImplementation(() => {}); });
afterEach(() => vi.restoreAllMocks());

describe('email edge functions escape user text', () => {
  it('daily-admin-digest: new user names and emails', async () => {
    const fn = loadFunction('daily-admin-digest', {
      profiles: [hostileRow({ created_at: new Date().toISOString(), subscription_status: 'free' })],
      user_roles: [{ user_id: 'admin-1', role: 'admin' }],
      email_send_log: [hostileRow({ status: 'failed', created_at: new Date().toISOString() })],
    });
    await fn.handler(cronRequest());
    expectEscaped(fn.emails);
  });

  it('pickup-reminder: booker name, listing title, pickup info and Swish name', async () => {
    const fn = loadFunction('pickup-reminder', {
      public_egg_sale_bookings: [hostileRow({ id: 'b1', listing_id: 'l1', packs: 2, status: 'reserved', customer_email: 'buyer@example.test', pickup_reminder_sent_at: null, pickup_slot_id: 's1', created_at: new Date().toISOString() })],
      public_egg_sale_listings: [hostileRow({ id: 'l1', swish_number: '123 456' })],
      egg_sale_pickup_slots: [hostileRow({ id: 's1', starts_at: tomorrow(), ends_at: tomorrow() })],
      egg_sale_booking_tokens: [{ token: 'tok' }],
    });
    await fn.handler(cronRequest());
    expectEscaped(fn.emails);
  });

  it('reko-pickup-reminder: listing title, REKO group and pickup place', async () => {
    const fn = loadFunction('reko-pickup-reminder', {
      public_egg_sale_listings: [hostileRow({ id: 'l1', user_id: 'u1', reko_enabled: true, reko_next_pickup_at: new Date(Date.now() + 2 * 86_400_000).toISOString(), reko_reminder_sent_for: null, stock_packs: 5, packs_available: 5, is_active: true })],
      profiles: [hostileRow({ user_id: 'u1', email: 'seller@example.test' })],
    });
    await fn.handler(cronRequest());
    expectEscaped(fn.emails);
    expect(fn.emails[0].html).not.toContain(`(${HOSTILE})`);
  });

  it('send-review-request: booker name and listing title', async () => {
    const fn = loadFunction('send-review-request', {
      public_egg_sale_bookings: [hostileRow({ id: 'b1', listing_id: 'l1', seller_user_id: 's1', status: 'picked_up', customer_email: 'buyer@example.test', review_requested_at: null, picked_up_at: new Date(Date.now() - 2 * 86_400_000).toISOString() })],
      public_egg_sale_listings: [hostileRow({ id: 'l1' })],
      egg_sale_review_tokens: [{ token: 'tok' }],
      egg_sale_reviews: [],
    });
    await fn.handler(cronRequest());
    expectEscaped(fn.emails);
  });

  it('process-egg-notifications: listing title in the waitlist offer', async () => {
    const fn = loadFunction('process-egg-notifications', {
      public_egg_sale_listings: [hostileRow({ id: 'l1', is_active: true })],
    }, {
      claim_egg_notifications: [{ id: 'n1', listing_id: 'l1', kind: 'waitlist_offer', destination: 'buyer@example.test', data: { offer_token: 'tok', expires_at: tomorrow() } }],
    });
    await fn.handler(cronRequest());
    expectEscaped(fn.emails);
  });

  it('marketplace-alerts-dispatch: listing titles from other users', async () => {
    const fn = loadFunction('marketplace-alerts-dispatch', {
      marketplace_alerts: [hostileRow({ id: 'a1', user_id: 'u1', is_active: true, category: null, region: null, search_term: null, last_notified_at: null, created_at: new Date(0).toISOString() })],
      marketplace_listings: [hostileRow({ id: 'm1', user_id: 'u2', status: 'active', price: 100, created_at: new Date().toISOString(), slug: 'annons' })],
      profiles: [hostileRow({ user_id: 'u1', email: 'buyer@example.test' })],
    });
    await fn.handler(cronRequest());
    expectEscaped(fn.emails);
  });

  it('map-listing-submit: the listing title in the confirmation email', async () => {
    const fn = loadFunction('map-listing-submit', {
      egg_listing_private: [],
      public_egg_sale_listings: [{ id: 'l1', slug: 'agg-123456' }],
    });
    const response = await fn.handler(new Request('https://test.invalid/fn', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '192.0.2.1' },
      body: JSON.stringify({
        title: HOSTILE, description: 'Färska ägg varje vecka.', location: 'Uppsala',
        owner_email: 'seller@example.test', eggs_per_pack: 6, price_per_pack: 40,
      }),
    }));
    expect(response.status, await response.clone().text()).toBe(200);
    expectEscaped(fn.emails);
  });
});
