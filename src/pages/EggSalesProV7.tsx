import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, BookOpenCheck, Check, ChevronRight, Clock, PackageCheck, Palette, Plus, ShoppingBasket } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import QueryNotice from '@/components/QueryNotice';
import CreateEggSaleListingDialog from '@/components/CreateEggSaleListingDialog';
import EggSalesListingsBrowser from '@/components/EggSalesListingsBrowser';
import ShareListingCard from '@/components/egg-sales/ShareListingCard';
import { useSellerBasket, useSellerBookings, useSellerListings } from '@/hooks/useEggSaleSellerData';
import { useSeo } from '@/hooks/useSeo';
import { supabase } from '@/integrations/supabase/client';
import { bookingTotal } from '@/lib/eggSalePricing';
import { buildSellerCustomers, buildSellerSummary, formatSellerKr, isSellerListingExpired, sellerListingRemaining } from '@/lib/eggSalesSeller';
import type { SellerBooking, SellerListing } from '@/lib/eggSalesSeller';
import '@/components/egg-sales/seller.css';

const EggBasket = lazy(() => import('@/components/egg-sales/EggBasket'));
const ManualEggSalesCard = lazy(() => import('@/components/ManualEggSalesCard'));
const EggSalesOverview = lazy(() => import('@/components/EggSalesOverview'));
const PUBLIC_APP_URL = String(import.meta.env.VITE_PUBLIC_APP_URL || 'https://honsgarden.se').replace(/\/+$/, '');
const TAB_NAMES = ['overview', 'listings', 'basket', 'sales'] as const;

function sellerDashboardLink(listingId?: string, tab: 'bookings' | 'pickups' = 'bookings', bookingId?: string) {
  const query = new URLSearchParams({ tab });
  if (listingId) query.set('listing', listingId);
  if (bookingId) query.set('booking', bookingId);
  return `/app/egg-sales/dashboard?${query}`;
}

export default function EggSalesProV7() {
  useSeo({ title: 'Agdas äggbod | Hönsgården', description: 'Säljsidor, bokningar och försäljning för din hönsgård.', path: '/app/egg-sales', noindex: true });
  const [params, setParams] = useSearchParams();
  const tab = TAB_NAMES.includes(params.get('tab') as typeof TAB_NAMES[number]) ? params.get('tab')! : 'overview';
  const listingsQuery = useSellerListings();
  const bookingsQuery = useSellerBookings();
  const basketQuery = useSellerBasket();
  const listings = useMemo(() => listingsQuery.data || [], [listingsQuery.data]);
  const bookings = useMemo(() => bookingsQuery.data || [], [bookingsQuery.data]);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const deadlines = listings.map(listing => Date.parse(listing.expires_at ?? '')).filter(deadline => Number.isFinite(deadline) && deadline > now);
    const timer = deadlines.length ? setTimeout(() => setNow(Date.now()), Math.min(2_147_483_647, Math.max(1, Math.min(...deadlines) - Date.now() + 1))) : undefined;
    const refresh = () => setNow(Date.now());
    window.addEventListener('focus', refresh);
    return () => { clearTimeout(timer); window.removeEventListener('focus', refresh); };
  }, [listings, now]);
  const attemptedGeocoding = useRef(new Set<string>());

  useEffect(() => {
    for (const listing of listings) {
      if (!listing.is_active || isSellerListingExpired(listing) || !listing.location || (listing.latitude != null && listing.longitude != null) || attemptedGeocoding.current.has(listing.id)) continue;
      attemptedGeocoding.current.add(listing.id);
      void supabase.functions.invoke('geocode-egg-listings', { body: { listing_id: listing.id } }).catch(() => undefined);
    }
  }, [listings]);

  const remainingFor = (listing: SellerListing) => bookingsQuery.isSuccess && basketQuery.isSuccess
    ? sellerListingRemaining(listing, bookings, basketQuery.data)
    : null;
  const primary = listings.find((listing) => listing.id === params.get('listing'))
    || listings.find((listing) => listing.is_active && !isSellerListingExpired(listing, now) && !listing.sold_out_manually && (remainingFor(listing) ?? 0) > 0)
    || listings.find((listing) => listing.is_active && !isSellerListingExpired(listing, now))
    || listings.find((listing) => !isSellerListingExpired(listing, now)) || listings[0];
  const summary = buildSellerSummary(bookings, listings, new Date());
  const customers = useMemo(() => buildSellerCustomers(bookings, listings), [bookings, listings]);
  const queue = [...summary.fresh, ...summary.unpaidPickup, ...summary.awaitingPickup].slice(0, 5);

  const navigateTab = (next: string, listingId?: string) => {
    setParams((previous) => {
      const updated = new URLSearchParams(previous);
      if (next === 'overview') updated.delete('tab'); else updated.set('tab', next);
      if (listingId) updated.set('listing', listingId);
      return updated;
    });
  };

  return (
    <div className="egg-seller" aria-labelledby="egg-seller-title">
      <header className="egg-seller__header">
        <h1 id="egg-seller-title">Agdas äggbod</h1>
        <div className="egg-seller__actions">
          <Button asChild variant="outline"><Link to={sellerDashboardLink(primary?.id)}>Bokningar <span className="egg-seller__plus">Plus</span></Link></Button>
          <CreateEggSaleListingDialog onCreated={(listing) => navigateTab('overview', listing.id)} trigger={<Button><Plus size={16} aria-hidden="true" /> Skapa säljsida</Button>} />
        </div>
      </header>

      <Tabs value={tab} onValueChange={(next) => navigateTab(next)}>
        <TabsList className="egg-seller__tabs" aria-label="Äggbodens delar">
          <TabsTrigger value="overview">Översikt</TabsTrigger>
          <TabsTrigger value="listings">Säljsidor</TabsTrigger>
          <TabsTrigger value="basket">Äggkorg</TabsTrigger>
          <TabsTrigger value="sales">Försäljning</TabsTrigger>
        </TabsList>

        {listingsQuery.isError ? <QueryNotice title="Kunde inte hämta dina säljsidor" onRetry={() => void listingsQuery.refetch()} />
          : listingsQuery.isPending ? <QueryNotice loading title="Hämtar din äggbod…" /> : <>
            <TabsContent value="overview" className="egg-seller__tab-content">
              {bookingsQuery.isError ? <QueryNotice title="Kunde inte hämta bokningarna" onRetry={() => void bookingsQuery.refetch()} />
                : bookingsQuery.isPending ? <p role="status">Hämtar bokningar…</p> : (
                  <dl className="egg-seller__metrics">
                    <div><dt>Att bekräfta</dt><dd>{summary.fresh.length}</dd></div>
                    <div><dt>Att lämna ut</dt><dd>{summary.awaitingPickup.length}</dd></div>
                    <div><dt>Bokat denna vecka</dt><dd>{formatSellerKr(summary.weekValue)}</dd><small>{summary.weekPacks} kartor · {summary.week.length} bokningar</small></div>
                  </dl>
                )}

              <div className="egg-seller__workspace">
                <section className="egg-seller__panel egg-seller__share" aria-labelledby="egg-seller-share-title">
                  <div className="egg-seller__section-heading">
                    <h2 id="egg-seller-share-title">Din säljsida</h2>
                    {primary && <CreateEggSaleListingDialog listing={primary} trigger={<Button variant="ghost">Redigera</Button>} />}
                  </div>
                  {listings.length > 1 && <div className="egg-seller__listing-select">
                    <label htmlFor="share-listing">Välj säljsida</label>
                    <select id="share-listing" value={primary?.id || ''} onChange={(event) => navigateTab('overview', event.target.value)}>
                      {listings.map((listing) => <option key={listing.id} value={listing.id}>{listing.title || 'Säljsida'}{isSellerListingExpired(listing, now) ? ' · Utgången' : listing.is_active ? '' : ' · Pausad'}</option>)}
                    </select>
                  </div>}
                  {primary ? <ShareListingCard listing={primary} remaining={remainingFor(primary)} publicBaseUrl={PUBLIC_APP_URL} /> : (
                    <div className="egg-seller__start">
                      <ShoppingBasket size={36} strokeWidth={1.3} aria-hidden="true" />
                      <h3>Öppna din äggbod</h3>
                      <p>En egen sida med bild, pris och hämtning. Köparna bokar via din länk.</p>
                      <CreateEggSaleListingDialog onCreated={(listing) => navigateTab('overview', listing.id)} />
                      <Link to="/s/bergs-agg">Se en exempelsida <ArrowUpRight size={16} aria-hidden="true" /></Link>
                    </div>
                  )}
                  {primary && basketQuery.isError && <p className="egg-seller__notice" role="alert">Kvarvarande antal kunde inte hämtas. <button onClick={() => void basketQuery.refetch()}>Försök igen</button></p>}
                </section>

                <section className="egg-seller__panel" aria-labelledby="egg-seller-bookings-title">
                  <div className="egg-seller__section-heading"><h2 id="egg-seller-bookings-title">Nästa att göra</h2><Link to={sellerDashboardLink(primary?.id)}>Alla bokningar <ArrowUpRight size={16} aria-hidden="true" /></Link></div>
                  {bookingsQuery.isSuccess && (queue.length ? <ul className="egg-seller__booking-list">
                    {queue.map((booking) => <PendingBooking key={booking.id} booking={booking} listing={listings.find((listing) => listing.id === booking.listing_id)} />)}
                  </ul> : <div className="egg-seller__empty"><Check size={26} strokeWidth={1.4} aria-hidden="true" /><p>{bookings.length ? 'Inga bokningar väntar på dig.' : 'Inga bokningar ännu.'}</p>{!bookings.length && primary?.is_active && !isSellerListingExpired(primary, now) && <p>Din säljsida är redo att delas.</p>}</div>)}
                  {(bookingsQuery.isPending || bookingsQuery.isError) && <p className="egg-seller__muted">{bookingsQuery.isPending ? 'Hämtar bokningar…' : 'Uppdatera bokningarna för att se vad som väntar.'}</p>}
                  <nav className="egg-seller__tools" aria-label="Fler säljverktyg">
                    {primary && <Link to={sellerDashboardLink(primary.id, 'pickups')}><PackageCheck size={17} aria-hidden="true" /><span>Öppna hämtlistan</span><span className="egg-seller__plus">Plus</span><ChevronRight size={16} aria-hidden="true" /></Link>}
                    <button onClick={() => navigateTab('sales')}><BookOpenCheck size={17} aria-hidden="true" /><span>Registrera en direktförsäljning</span><ChevronRight size={16} aria-hidden="true" /></button>
                    <button onClick={() => navigateTab('basket')}><ShoppingBasket size={17} aria-hidden="true" /><span>Publicera ägg från korgen</span><ChevronRight size={16} aria-hidden="true" /></button>
                    <Link to={`/app/egg-sales/anpassa${primary ? `?listing=${encodeURIComponent(primary.id)}` : ''}`}><Palette size={17} aria-hidden="true" /><span>Anpassa säljsidan</span><span className="egg-seller__plus">Plus</span><ChevronRight size={16} aria-hidden="true" /></Link>
                  </nav>
                </section>
              </div>
            </TabsContent>
            <TabsContent value="listings" className="egg-seller__tab-content"><EggSalesListingsBrowser onShare={(listingId) => navigateTab('overview', listingId)} /></TabsContent>
            <TabsContent value="basket" className="egg-seller__tab-content"><Suspense fallback={<p role="status">Hämtar äggkorgen…</p>}><EggBasket listings={listings} /></Suspense></TabsContent>
            <TabsContent value="sales" className="egg-seller__tab-content">
              <Suspense fallback={<p role="status">Hämtar försäljningen…</p>}><ManualEggSalesCard startOpen /><EggSalesOverview /></Suspense>
              <section className="egg-seller__panel" aria-labelledby="egg-seller-customers-title">
                <div className="egg-seller__section-heading"><h2 id="egg-seller-customers-title">Kunder som bokat</h2><Link to="/app/forsaljningsjournal">Försäljningsjournal <ArrowUpRight size={16} aria-hidden="true" /></Link></div>
                {bookingsQuery.isError ? <QueryNotice title="Kundöversikten kunde inte hämtas" onRetry={() => void bookingsQuery.refetch()} /> : bookingsQuery.isPending ? <p role="status">Hämtar kunder…</p> : customers.length ? (
                  <ul className="egg-seller__customers">{customers.slice(0, 8).map((customer) => <li key={customer.key}><span><strong>{customer.name}</strong><small>{customer.orders} {customer.orders === 1 ? 'bokning' : 'bokningar'} · {customer.packs} kartor{customer.orders > 1 ? ' · Återkommande' : ''}</small></span><strong>{formatSellerKr(customer.value)}</strong></li>)}</ul>
                ) : <p className="egg-seller__muted">När någon bokar visas kunden här.</p>}
              </section>
            </TabsContent>
          </>}
      </Tabs>
    </div>
  );
}

function PendingBooking({ booking, listing }: { booking: SellerBooking; listing?: SellerListing }) {
  const isNew = ['pending', 'reserved'].includes(booking.status);
  const label = isNew ? 'Att bekräfta' : booking.status === 'picked_up' ? 'Hämtad · Obetald' : booking.status === 'packed' ? 'Packad · Väntar på hämtning' : 'Att lämna ut';
  const Icon = isNew ? Clock : PackageCheck;
  return <li><Link to={sellerDashboardLink(booking.listing_id, 'bookings', booking.id)}><Icon size={18} aria-hidden="true" /><span><strong>{booking.customer_name || 'Kund'}</strong><small>{booking.packs} {booking.packs === 1 ? 'karta' : 'kartor'} · {formatSellerKr(bookingTotal(booking, listing))}</small><small>{label}</small></span><ChevronRight size={16} aria-hidden="true" /></Link></li>;
}
