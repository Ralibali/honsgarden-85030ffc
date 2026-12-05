import { describe, expect, it } from 'vitest';
import { buildSellerCustomers, buildSellerSummary, isSellerListingExpired, journalSalesOutsideBookings, listingShareText, sellerListingRemaining, type SellerBooking, type SellerListing } from '@/lib/eggSalesSeller';

const listing = (patch: Partial<SellerListing> = {}) => ({ id: 'l1', title: 'Gårdsägg', eggs_per_pack: 12, packs_available: 10, stock_packs: 999, price_per_pack: 60.5, price_tiers: [], ...patch }) as SellerListing;
const booking = (patch: Partial<SellerBooking> = {}) => ({ id: 'b1', listing_id: 'l1', packs: 1, status: 'reserved', payment_status: 'unpaid', created_at: '2026-12-02T12:00:00', customer_name: 'Anna', customer_phone: null, customer_email: null, ...patch }) as SellerBooking;

describe('seller availability', () => {
  it('uses the public quota rather than the stale stock_packs display field', () => {
    expect(sellerListingRemaining(listing(), [], null)).toBe(10);
  });
  it('keeps picked-up and no-show orders in the database quota, releases only cancelled', () => {
    const orders = [booking({ packs: 2 }), booking({ id: 'picked', status: 'picked_up', packs: 3 }), booking({ id: 'cancelled', status: 'cancelled', packs: 4 }), booking({ id: 'missed', status: 'no_show', packs: 1 }), booking({ id: 'other', listing_id: 'l2', packs: 50 })];
    expect(sellerListingRemaining(listing(), orders, null)).toBe(4);
  });
  it('limits a connected page to whole cartons actually available in its basket', () => {
    expect(sellerListingRemaining(listing(), [], { listing_id: 'l1', available: 35 })).toBe(2);
    expect(sellerListingRemaining(listing(), [], { listing_id: 'l2', available: 0 })).toBe(10);
    expect(sellerListingRemaining(listing(), [], { listing_id: 'l1', available: -12 })).toBe(0);
  });
  it('does not present a negative quota or divide by a missing carton size', () => {
    expect(sellerListingRemaining(listing(), [booking({ packs: 12 })], null)).toBe(0);
    expect(sellerListingRemaining(listing({ eggs_per_pack: 0 }), [], { listing_id: 'l1', available: 30 })).toBe(0);
  });
});

describe('seller summary', () => {
  it('separates confirmation, pickup and unpaid pickup without reopening refunds', () => {
    const rows = [booking(), booking({ id: 'ready', status: 'packed', payment_status: 'paid' }), booking({ id: 'unpaid', status: 'picked_up' }), booking({ id: 'refunded', status: 'picked_up', payment_status: 'refunded' }), booking({ id: 'cancelled', status: 'cancelled' }), booking({ id: 'no-show', status: 'no_show' })];
    const result = buildSellerSummary(rows, [listing()], new Date('2026-12-05T12:00:00'));
    expect(result.fresh.map((row) => row.id)).toEqual(['b1']);
    expect(result.awaitingPickup.map((row) => row.id)).toEqual(['ready']);
    expect(result.unpaidPickup.map((row) => row.id)).toEqual(['unpaid']);
    expect(result.weekValue).toBe(181.5);
  });
  it('uses accepted prices and excludes records outside the current week or in the future', () => {
    const rows = [booking({ total_price_sek: 48.75 }), booking({ id: 'old', created_at: '2026-11-29T23:59:00' }), booking({ id: 'future', created_at: '2026-12-06T12:00:00' })];
    const result = buildSellerSummary(rows, [listing({ price_per_pack: 70 })], new Date('2026-12-05T12:00:00'));
    expect(result.weekValue).toBe(48.75);
    expect(result.week).toHaveLength(1);
  });
  it('does not count the journal copy of an order twice, while retaining direct and legacy sales', () => {
    const direct = { id: 'direct', sourceBookingId: undefined };
    const orphan = { id: 'old-sale', sourceBookingId: 'old-booking' };
    const linked = { id: 'journal-copy', sourceBookingId: 'b1' };
    expect(journalSalesOutsideBookings([direct, linked, orphan], [booking()])).toEqual([direct, orphan]);
  });
});

describe('customers and share copy', () => {
  it('recognises repeat orders with equivalent Swedish phone formats', () => {
    const result = buildSellerCustomers([booking({ customer_phone: '+46 70-123 45 67' }), booking({ id: 'b2', customer_phone: '0701234567' })], [listing()]);
    expect(result).toHaveLength(1);
    expect(result[0].orders).toBe(2);
  });
  it('does not merge people by name or call one large order a repeat customer', () => {
    const result = buildSellerCustomers([booking({ packs: 5 }), booking({ id: 'b2' })], [listing()]);
    expect(result).toHaveLength(2);
    expect(result.every((customer) => customer.orders === 1)).toBe(true);
  });
  it('does not include cancelled or refunded purchases in repeat-customer counts', () => {
    expect(buildSellerCustomers([booking({ status: 'cancelled' }), booking({ payment_status: 'refunded' })], [listing()])).toEqual([]);
  });
  it('uses the single-carton tier in shared prices', () => {
    expect(listingShareText(listing({ price_tiers: [{ min_qty: 1, max_qty: 3, price_per_pack: 55.5 }] }), 'https://honsgarden.se/s/gard')).toContain('55,5 kr för en karta');
  });
  it('shares actual carton size, decimal price and pickup, without invented claims', () => {
    const text = listingShareText(listing({ location: 'Berg', pickup_info: 'Fredag 16–18' }), 'https://honsgarden.se/s/gardsagg');
    expect(text).toContain('12 ägg per karta · 60,5 kr för en karta');
    expect(text).toContain('Hämtning i Berg.');
    expect(text).toContain('Fredag 16–18');
    expect(text).toContain('Boka här: https://honsgarden.se/s/gardsagg');
    expect(text).not.toMatch(/populär|bäst|ekologisk|rabatt|kvar/);
  });
});


describe('seller expiry', () => {
  const now = Date.parse('2026-12-05T12:00:00Z');
  it.each([
    [null, false],
    ['2026-12-05T12:00:00.001Z', false],
    ['2026-12-05T12:00:00Z', true],
    ['2026-12-05T11:00:00Z', true],
    ['not-a-date', true],
    ['', true],
  ] as const)('treats deadline %s as expired=%s', (expires_at, expected) => {
    expect(isSellerListingExpired({ expires_at }, now)).toBe(expected);
  });
});
