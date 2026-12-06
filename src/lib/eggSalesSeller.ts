import type { Tables } from '@/integrations/supabase/types';
import { bookingTotal, getPricePerPack, normalizeTiers } from '@/lib/eggSalePricing';

export type SellerListing = Tables<'public_egg_sale_listings'>;
export type SellerBooking = Tables<'public_egg_sale_bookings'> & {
  total_price_sek?: number | null;
  reference?: string | null;
};

export interface SellerBasket {
  start_day: string;
  opening_eggs: number;
  household: number;
  listing_id: string | null;
  collected: number;
  used: number;
  manual: number;
  reserved: number;
  picked: number;
  available: number;
  withheld: number;
  awaiting_review: number;
}

export function formatSellerKr(value: number) {
  return `${value.toLocaleString('sv-SE', { maximumFractionDigits: 2 })} kr`;
}

/** No date means no expiry. Invalid and reached deadlines are closed. */
export function isSellerListingExpired(listing: Pick<SellerListing, 'expires_at'>, now = Date.now()): boolean {
  if (listing.expires_at == null) return false;
  const deadline = Date.parse(listing.expires_at);
  return !Number.isFinite(deadline) || deadline <= now;
}

export function sellerUnitPrice(listing: Pick<SellerListing, 'price_per_pack' | 'price_tiers'>) {
  return getPricePerPack(1, normalizeTiers(listing.price_tiers), listing.price_per_pack);
}

/** Match the public booking quota. Picked-up orders still consume that quota. */
export function sellerListingRemaining(
  listing: Pick<SellerListing, 'id' | 'packs_available' | 'eggs_per_pack'>,
  bookings: Pick<SellerBooking, 'listing_id' | 'status' | 'packs'>[],
  basket: Pick<SellerBasket, 'listing_id' | 'available'> | null,
) {
  const reserved = bookings
    .filter((booking) => booking.listing_id === listing.id && booking.status !== 'cancelled')
    .reduce((sum, booking) => sum + Math.max(0, Number(booking.packs) || 0), 0);
  const quota = Math.max(0, (Number(listing.packs_available) || 0) - reserved);
  if (basket?.listing_id !== listing.id) return quota;
  const size = Number(listing.eggs_per_pack);
  return size > 0 ? Math.min(quota, Math.floor(Math.max(0, basket.available) / size)) : 0;
}

export function isOpenSellerBooking(booking: Pick<SellerBooking, 'status' | 'payment_status'>) {
  return !['cancelled', 'no_show', 'refunded'].includes(booking.status)
    && booking.payment_status !== 'refunded';
}

export function buildSellerSummary(bookings: SellerBooking[], listings: SellerListing[], now: Date) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const active = bookings.filter(isOpenSellerBooking);
  const fresh = active.filter((booking) => ['pending', 'reserved'].includes(booking.status));
  const awaitingPickup = active.filter((booking) => ['confirmed', 'paid', 'packed'].includes(booking.status));
  const unpaidPickup = active.filter((booking) => booking.status === 'picked_up' && booking.payment_status === 'unpaid');
  const week = active.filter((booking) => {
    const time = new Date(booking.created_at).getTime();
    return time >= start.getTime() && time <= now.getTime();
  });
  const byId = new Map(listings.map((listing) => [listing.id, listing]));
  const value = (rows: SellerBooking[]) => rows.reduce((sum, booking) => sum + bookingTotal(booking, byId.get(booking.listing_id)), 0);
  return { fresh, awaitingPickup, unpaidPickup, week, weekValue: value(week), weekPacks: week.reduce((sum, b) => sum + b.packs, 0) };
}

/** A repeat buyer has multiple orders, never just one large order. */
export function buildSellerCustomers(bookings: SellerBooking[], listings: SellerListing[]) {
  const byId = new Map(listings.map((listing) => [listing.id, listing]));
  const customers = new Map<string, { key: string; name: string; orders: number; packs: number; value: number }>();
  for (const booking of bookings.filter(isOpenSellerBooking)) {
    const phone = String(booking.customer_phone || '').replace(/[\s()-]/g, '').replace(/^\+46/, '0').replace(/^0046/, '0');
    const email = String(booking.customer_email || '').trim().toLowerCase();
    // Names alone cannot safely identify two different people as the same buyer.
    const key = phone ? `phone:${phone}` : email ? `email:${email}` : `booking:${booking.id}`;
    const row = customers.get(key) || { key, name: booking.customer_name || 'Kund', orders: 0, packs: 0, value: 0 };
    row.orders += 1;
    row.packs += booking.packs;
    row.value += bookingTotal(booking, byId.get(booking.listing_id));
    customers.set(key, row);
  }
  return [...customers.values()].sort((a, b) => b.orders - a.orders || b.value - a.value);
}

export function listingShareText(listing: Pick<SellerListing, 'title' | 'price_per_pack' | 'price_tiers' | 'eggs_per_pack' | 'pickup_info' | 'location' | 'reko_enabled' | 'reko_pickup_location'>, url: string) {
  const place = listing.reko_enabled ? listing.reko_pickup_location || listing.location : listing.location;
  return [
    listing.title,
    `${listing.eggs_per_pack} ägg per karta · ${formatSellerKr(sellerUnitPrice(listing))} för en karta`,
    place ? `Hämtning i ${place}.` : '',
    listing.pickup_info || '',
    `Boka här: ${url}`,
  ].filter(Boolean).join('\n');
}

/** Journal rows created from bookings must not be added to the same booking twice. */
export function journalSalesOutsideBookings<T extends { sourceBookingId?: string }>(sales: T[], bookings: Pick<SellerBooking, 'id'>[]) {
  const represented = new Set(bookings.map((booking) => booking.id));
  return sales.filter((sale) => !sale.sourceBookingId || !represented.has(sale.sourceBookingId));
}
