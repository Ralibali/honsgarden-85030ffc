import { useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Egg, Loader2, MapPin, Pencil, Search, Share2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import QueryNotice from '@/components/QueryNotice';
import CreateEggSaleListingDialog from '@/components/CreateEggSaleListingDialog';
import { useSellerBasket, useSellerBookings, useSellerListings } from '@/hooks/useEggSaleSellerData';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { formatSellerKr, isSellerListingExpired, sellerUnitPrice, sellerListingRemaining, type SellerListing } from '@/lib/eggSalesSeller';

type StatusFilter = 'all' | 'active' | 'paused' | 'soldout' | 'expired';
type SortBy = 'recent' | 'title' | 'price_asc' | 'price_desc' | 'stock_desc' | 'stock_asc';
const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('sv-SE');

export default function EggSalesListingsBrowser({ onShare }: { onShare: (listingId: string) => void }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [sort, setSort] = useState<SortBy>('recent');
  const [busy, setBusy] = useState<string[]>([]);
  const pending = useRef(new Set<string>());
  const query = useSellerListings();
  const bookings = useSellerBookings();
  const basket = useSellerBasket();
  const listings = useMemo(() => query.data || [], [query.data]);
  const remainingFor = (listing: SellerListing) => bookings.isSuccess && basket.isSuccess ? sellerListingRemaining(listing, bookings.data, basket.data) : null;
  const statusOf = (listing: SellerListing): StatusFilter => isSellerListingExpired(listing) ? 'expired' : !listing.is_active ? 'paused' : listing.sold_out_manually || remainingFor(listing) === 0 ? 'soldout' : 'active';
  const filtered = listings.filter((listing) => (status === 'all' || statusOf(listing) === status)
    && normalize(`${listing.title} ${listing.location || ''} ${listing.slug}`).includes(normalize(search.trim()))).sort((a, b) => {
      if (sort === 'title') return a.title.localeCompare(b.title, 'sv');
      if (sort === 'price_asc') return sellerUnitPrice(a) - sellerUnitPrice(b);
      if (sort === 'price_desc') return sellerUnitPrice(b) - sellerUnitPrice(a);
      if (sort === 'stock_desc') return (remainingFor(b) ?? -1) - (remainingFor(a) ?? -1);
      if (sort === 'stock_asc') return (remainingFor(a) ?? Infinity) - (remainingFor(b) ?? Infinity);
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    });

  const mutate = async (listing: SellerListing, action: 'pause' | 'soldout' | 'delete' | 'renew') => {
    if (pending.current.has(listing.id)) return;
    if (action === 'renew' && (listing.listing_kind !== 'simple' || !isSellerListingExpired(listing))) return;
    if (action === 'delete' && !window.confirm(`Ta bort säljsidan ”${listing.title}” och dess bokningar? Åtgärden går inte att ångra. Du kan pausa sidan om du vill behålla historiken.`)) return;
    pending.current.add(listing.id);
    setBusy([...pending.current]);
    try {
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError || !auth.user || auth.user.id !== listing.user_id) throw new Error('Logga in på säljsidans konto igen.');
      const table = supabase.from('public_egg_sale_listings');
      const request = action === 'delete' ? table.delete() : table.update(action === 'renew' ? { expires_at: new Date(Date.now() + 60 * 24 * 3600 * 1000).toISOString(), is_active: true } : action === 'pause' ? { is_active: !listing.is_active } : { sold_out_manually: !listing.sold_out_manually });
      if (action === 'renew') request.eq('listing_kind', 'simple');
      const { error } = await request.eq('id', listing.id).eq('user_id', auth.user.id).select('id').single();
      if (error) throw error;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['agda-pro-listings'] }),
        queryClient.invalidateQueries({ queryKey: ['agda-pro-bookings'] }),
        queryClient.invalidateQueries({ queryKey: ['egg-basket'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-listings'] }),
        queryClient.invalidateQueries({ queryKey: ['agda-customize-listings'] }),
        queryClient.invalidateQueries({ queryKey: ['public-egg-sale-listing-v3', listing.slug] }),
      ]);
      toast({ title: action === 'renew' ? 'Säljsidan är förnyad i 60 dagar' : action === 'delete' ? 'Säljsidan är borttagen' : action === 'pause' ? listing.is_active ? 'Säljsidan är pausad' : 'Säljsidan är aktiv' : listing.sold_out_manually ? 'Markeringen är borttagen' : 'Säljsidan är markerad som slutsåld' });
    } catch (error) {
      toast({ title: 'Kunde inte uppdatera säljsidan', description: (error as Error).message, variant: 'destructive' });
    } finally {
      pending.current.delete(listing.id);
      setBusy([...pending.current]);
    }
  };
  const clear = () => { setSearch(''); setStatus('all'); setSort('recent'); };

  if (query.isError) return <QueryNotice title="Kunde inte hämta dina säljsidor" onRetry={() => void query.refetch()} />;
  if (query.isPending) return <QueryNotice loading title="Hämtar säljsidor…" />;

  return <section className="egg-seller__listings" aria-labelledby="seller-listings-heading">
    <div className="egg-seller__section-heading"><h2 id="seller-listings-heading">Dina säljsidor</h2><span className="egg-seller__muted">{listings.length} {listings.length === 1 ? 'sida' : 'sidor'}</span></div>
    {listings.length > 0 && <div className="egg-seller__filters">
      <label className="egg-seller__search"><Search size={17} aria-hidden="true" /><span className="sr-only">Sök bland dina säljsidor</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} maxLength={80} placeholder="Sök på titel eller plats" /></label>
      <label><span className="sr-only">Sortera säljsidor</span><select value={sort} onChange={(event) => setSort(event.target.value as SortBy)}><option value="recent">Senast uppdaterad</option><option value="title">Titel A–Ö</option><option value="price_asc">Lägst pris</option><option value="price_desc">Högst pris</option><option value="stock_desc">Flest kvar att boka</option><option value="stock_asc">Färst kvar att boka</option></select></label>
    </div>}
    {listings.length > 0 && <div className="egg-seller__status-filters" aria-label="Filtrera säljsidor">
      {([['all', 'Alla'], ['active', 'Aktiva'], ['paused', 'Pausade'], ['soldout', 'Slutsålda'], ['expired', 'Utgångna']] as const).map(([key, label]) => <button key={key} aria-pressed={status === key} onClick={() => setStatus(key)}>{label}<span>{key === 'all' ? listings.length : listings.filter((listing) => statusOf(listing) === key).length}</span></button>)}
      {(search || status !== 'all' || sort !== 'recent') && <button className="egg-seller__clear" onClick={clear}><X size={14} aria-hidden="true" />Rensa</button>}
    </div>}
    {(bookings.isError || basket.isError) && <p className="egg-seller__notice" role="alert">Kvarvarande antal kunde inte hämtas. <button onClick={() => { void bookings.refetch(); void basket.refetch(); }}>Försök igen</button></p>}
    {filtered.length > 0 ? <div className="egg-seller__listing-grid">{filtered.map((listing) => {
      const remaining = remainingFor(listing);
      const state = statusOf(listing);
      const saving = busy.includes(listing.id);
      return <article className="egg-listing" key={listing.id} aria-label={listing.title}>
        <div className="egg-listing__photo">{listing.image_url ? <img src={listing.image_url} alt="" width="320" height="220" loading="lazy" /> : <Egg size={36} strokeWidth={1.2} aria-hidden="true" />}</div>
        <div className="egg-listing__body"><div className="egg-listing__heading"><h3>{listing.title || 'Säljsida'}</h3><span>{state === 'expired' ? 'Utgången' : state === 'paused' ? 'Pausad' : state === 'soldout' ? 'Slutsåld' : 'Aktiv'}</span></div>
          {listing.location && <p className="egg-listing__location"><MapPin size={14} aria-hidden="true" />{listing.location}</p>}
          <dl><div><dt>Per karta</dt><dd>{formatSellerKr(sellerUnitPrice(listing))}</dd></div><div><dt>Ägg</dt><dd>{listing.eggs_per_pack}</dd></div><div><dt>Kvar att boka</dt><dd>{state === 'expired' ? 'Utgången' : state === 'paused' ? 'Pausad' : listing.sold_out_manually ? '0' : remaining ?? '—'}</dd></div></dl>
          <div className="egg-listing__actions"><Button disabled={!listing.is_active || state === 'expired' || saving} onClick={() => onShare(listing.id)}><Share2 size={16} aria-hidden="true" />Dela</Button><CreateEggSaleListingDialog listing={listing} trigger={<Button variant="outline" disabled={saving}><Pencil size={15} aria-hidden="true" />Redigera</Button>} /></div>
          <details className="egg-listing__manage"><summary>Hantera säljsida</summary><div>{state === 'expired' ? listing.listing_kind === 'simple' && <Button variant="outline" disabled={saving} onClick={() => void mutate(listing, 'renew')}>Förnya 60 dagar</Button> : <Button variant="outline" disabled={saving} onClick={() => void mutate(listing, 'pause')}>{listing.is_active ? 'Pausa' : 'Aktivera'}</Button>}<Button variant="outline" disabled={saving} onClick={() => void mutate(listing, 'soldout')}>{listing.sold_out_manually ? 'Ta bort slutsåld' : 'Markera slutsåld'}</Button><Button variant="ghost" className="text-destructive" disabled={saving} onClick={() => void mutate(listing, 'delete')}>Ta bort</Button></div></details>
          {saving && <p role="status" className="egg-seller__saving"><Loader2 className="animate-spin" size={14} aria-hidden="true" />Sparar…</p>}
        </div>
      </article>;
    })}</div> : <div className="egg-seller__start"><Egg size={34} aria-hidden="true" /><h3>{listings.length ? 'Inga säljsidor matchar' : 'Skapa din första säljsida'}</h3>{listings.length ? <Button variant="outline" onClick={clear}>Rensa filter</Button> : <CreateEggSaleListingDialog onCreated={(listing) => onShare(listing.id)} />}</div>}
  </section>;
}
