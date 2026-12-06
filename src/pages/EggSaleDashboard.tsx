import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import PlusFeatureGate from '@/components/PlusFeatureGate';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import BookingStatusActions from '@/components/egg-sales/BookingStatusActions';
import PickupList from '@/components/egg-sales/PickupList';
import QueryNotice from '@/components/QueryNotice';
import PriceTiersEditor from '@/components/egg-sales/PriceTiersEditor';
import BulkPriceTiersPanel from '@/components/egg-sales/BulkPriceTiersPanel';
import { bookingTotal, atomicEggOrdersEnabled } from '@/lib/eggSalePricing';
import { isEggPaymentDue, isUnpaidEggPickup } from '@/lib/eggOrderStatus';
import { useSellerBoardBookings, useSellerListings, useSellerPickupBookings } from '@/hooks/useEggSaleSellerData';
import { localCalendarDate } from '@/lib/datetime';
import { addDaysIso } from '@/lib/isoDay';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  BellRing,
  Calendar,
  ClipboardList,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  PackageCheck,
  Pause,
  Play,
  Plus,
  Repeat,
  Tag,
  Users,
  Wallet,
} from 'lucide-react';

type Row = Record<string, any>;

const SELLER_TABS = [
  { key: 'bookings', label: 'Bokningar', icon: PackageCheck },
  { key: 'pickups', label: 'Hämtlista', icon: ClipboardList },
  { key: 'slots', label: 'Tider', icon: Calendar },
  { key: 'prices', label: 'Priser', icon: Tag },
  { key: 'waitlist', label: 'Väntelista', icon: Users },
  { key: 'subscriptions', label: 'Abonnemang', icon: Repeat },
  { key: 'stats', label: 'Statistik', icon: BarChart3 },
] as const;

const STATUS_COLUMNS = [
  { key: 'reserved', label: 'Ny' },
  { key: 'confirmed', label: 'Bekräftad' },
  { key: 'paid', label: 'Betald' },
  { key: 'packed', label: 'Packad' },
  { key: 'picked_up', label: 'Hämtad' },
  { key: 'cancelled', label: 'Avbokad' },
  { key: 'no_show', label: 'Ej hämtad' },
  { key: 'refunded', label: 'Återbetald' },
] as const;

const kr = (value: unknown) => `${Number(value || 0).toLocaleString('sv-SE',{maximumFractionDigits:2})} kr`;
const dt = (value?: string | null) => value ? new Date(value).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' }) : 'Ingen tid vald';

async function currentUserId() {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error('Inte inloggad');
  return data.user.id;
}

export default function EggSaleDashboardPage() {
  return (
    <PlusFeatureGate
      title="Säljarens kontrollrum"
      description="Hantera bokningar, tider, väntelista och abonnemang."
      featureName="Säljardashboard"
      featureKey="eggsales"
      benefits={['Bokningsflöde', 'Massåtgärder', 'Orderlänkar', 'Väntelista och abonnemang']}
    >
      <Dashboard />
    </PlusFeatureGate>
  );
}

function Dashboard() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const selectedId = params.get('listing');
  const requestedTab = params.get('tab');
  const tab = SELLER_TABS.find(item => item.key === requestedTab)?.key ?? 'bookings';
  const { data: listings = [], isLoading, isError, refetch } = useSellerListings();
  const setView = (listingId: string, nextTab: string, bookingId?: string) => {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      next.set('listing', listingId);
      next.set('tab', nextTab);
      if (bookingId) next.set('booking', bookingId);
      else next.delete('booking');
      return next;
    });
  };

  if (isLoading) return <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  if (isError && !listings.length) return <Card><CardContent className="space-y-3 p-6"><p role="alert">Säljsidorna kunde inte hämtas.</p><Button variant="outline" onClick={() => void refetch()}>Försök igen</Button></CardContent></Card>;
  if (!listings.length) return <Card><CardContent className="p-8 text-center"><p className="mb-3">Du har ingen säljsida ännu.</p><Button onClick={() => navigate('/app/egg-sales')}>Skapa säljsida</Button></CardContent></Card>;

  const listing = listings.find((item) => item.id === selectedId) || listings[0];

  return (
    <div className="mx-auto max-w-7xl space-y-4 pb-12">
      {isError && <p role="alert" className="text-sm text-destructive">Säljsidorna kunde inte uppdateras. <button className="underline" onClick={() => void refetch()}>Försök igen</button></p>}
      <div>
        <Button variant="ghost" size="sm" onClick={() => navigate('/app/egg-sales')}><ArrowLeft className="mr-1 h-4 w-4" />Tillbaka</Button>
        <h1 className="font-serif text-3xl">Säljarens kontrollrum</h1>
        <p className="text-sm text-muted-foreground">Från ny bokning till betald och hämtad.</p>
      </div>

      {listings.length > 1 && <Card><CardContent className="flex flex-wrap gap-2 p-3">{listings.map((item) => <Button key={item.id} size="sm" className="min-h-11" aria-pressed={item.id === listing.id} variant={item.id === listing.id ? 'default' : 'outline'} onClick={() => setView(item.id, tab)}>{item.title || 'Säljsida'}</Button>)}</CardContent></Card>}

      <Tabs value={tab} onValueChange={(next) => setView(listing.id, next)}>
        <TabsList aria-label="Säljarens kontrollrum" className="flex h-auto w-full flex-wrap justify-start gap-1">
          {SELLER_TABS.map(({ key, label, icon: Icon }) => (
            <TabsTrigger key={key} value={key} className="min-h-11 gap-1 text-xs">
              <Icon className="h-4 w-4" aria-hidden="true" />{label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="bookings"><BookingsBoard key={listing.id} listing={listing} bookingId={params.get('booking')} /></TabsContent>
        <TabsContent value="pickups"><PickupsPanel key={listing.id} listingId={listing.id} onOpenBooking={(id) => setView(listing.id, 'bookings', id)} /></TabsContent>
        <TabsContent value="slots"><SlotsPanel key={listing.id} listing={listing} /></TabsContent>
        <TabsContent value="prices" className="space-y-4">
          <PriceTiersEditor listing={listing as any} />
          {listings.length > 1 && <BulkPriceTiersPanel listings={listings as any} />}
        </TabsContent>
        <TabsContent value="waitlist"><WaitlistPanel listing={listing} /></TabsContent>
        <TabsContent value="subscriptions"><SubscriptionsPanel listing={listing} /></TabsContent>
        <TabsContent value="stats"><StatsPanel listing={listing} /></TabsContent>
      </Tabs>
    </div>
  );
}

function PickupsPanel({ listingId, onOpenBooking }: { listingId: string; onOpenBooking: (id: string) => void }) {
  const query = useSellerPickupBookings(listingId);
  if (query.isError) return <QueryNotice title="Hämtlistan kunde inte hämtas" onRetry={() => void query.refetch()} />;
  if (query.isPending) return <QueryNotice loading title="Hämtar hämtlistan…" />;
  return <PickupList bookings={query.data} onOpenBooking={onOpenBooking} />;
}

function BookingsBoard({ listing, bookingId }: { listing: Row; bookingId: string | null }) {
  const qc = useQueryClient();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const { data: bookings = [], isPending: isLoading, isError, refetch } = useSellerBoardBookings(listing.id);
  const currentCard = useRef<HTMLDivElement>(null);
  const foundBooking = Boolean(bookingId && bookings.some(booking => booking.id === bookingId));
  useEffect(() => {
    if (foundBooking && !isError) currentCard.current?.focus();
  }, [bookingId, foundBooking, isError]);

  const update = useMutation({
    mutationFn: async ({ ids, status, paymentStatus }: { ids: string[]; status: string; paymentStatus?: string }) => {
      if(atomicEggOrdersEnabled){const {error}=await (supabase as any).rpc('transition_egg_orders',{p_ids:ids,p_status:status,p_mark_paid:paymentStatus==='paid'});if(error)throw error;return;}
      const now = new Date().toISOString();
      for (const id of ids) {
        const current=bookings.find(b=>b.id===id);
        const patch: Row = { status:status==='paid'&&['packed','picked_up'].includes(current?.status)?current.status:status==='refunded'?current?.status:status, updated_at: now };
        if(status==='refunded')patch.payment_status='refunded';
        const stamp: Row = { confirmed: 'confirmed_at', paid: 'paid_at', packed: 'packed_at', picked_up: 'picked_up_at', cancelled: 'cancelled_at', no_show: 'no_show_at', refunded: 'refunded_at' };
        if (stamp[status]) patch[stamp[status]] = now;
        if (paymentStatus) patch.payment_status = paymentStatus;
        const { error } = await (supabase as any).from('public_egg_sale_bookings').update(patch).eq('id', id).eq('listing_id', listing.id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      setSelected(new Set());
      void qc.invalidateQueries({predicate:query=>['dash-bookings','seller-pickups','dash-stats-bookings','agda-pro-bookings','egg-sales-overview-bookings','egg-basket','egg-sales-journal','transactions','public-basket-packs'].includes(String(query.queryKey[0]))});
      toast({ title: 'Bokningarna är uppdaterade' });
    },
    onError: (error: Error) => toast({ title: 'Kunde inte uppdatera', description: error.message, variant: 'destructive' }),
  });

  const groups = useMemo(() => {
    const result: Row = Object.fromEntries(STATUS_COLUMNS.map((column) => [column.key, []]));
    for (const booking of bookings) {
      let key = booking.status === 'pending' ? 'reserved' : booking.status || 'reserved';
      if (booking.payment_status === 'paid' && ['reserved', 'confirmed'].includes(key)) key = 'paid';
      if (result[key]) result[key].push(booking);
    }
    return result;
  }, [bookings]);

  const selectedIds = Array.from(selected);
  const toggle = (id: string) => setSelected((current) => { const next = new Set(current); next.has(id) ? next.delete(id) : next.add(id); return next; });

  const unpaidPickups = useMemo(() => bookings.filter(isUnpaidEggPickup)
    .sort((a, b) => new Date(a.picked_up_at).getTime() - new Date(b.picked_up_at).getTime()), [bookings]);

  const sendReminder = useMutation({
    mutationFn: async (bookingId: string) => {
      const { data, error } = await supabase.functions.invoke('send-payment-reminder', { body: { booking_id: bookingId } });
      if (error) throw error;
      if (data && data.ok === false) throw new Error(data.reason || 'Påminnelsen kunde inte skickas.');
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['dash-bookings', listing.id] });
      toast({ title: 'Påminnelse skickad', description: 'Kunden får ett mejl inom kort.' });
    },
    onError: (err: Error) => toast({ title: 'Kunde inte skicka påminnelse', description: err.message, variant: 'destructive' }),
  });

  if (isError) return <Card><CardContent className="p-6"><p role="alert">Bokningarna kunde inte hämtas.</p><Button variant="outline" onClick={()=>void refetch()}>Försök igen</Button></CardContent></Card>;
  if (isLoading) return <Card><CardContent className="p-6">Laddar bokningar…</CardContent></Card>;

  return <div className="space-y-3">
    {bookingId && !foundBooking && <p role="status">Den valda bokningen finns inte längre på den här säljsidan.</p>}
    {selectedIds.length > 0 && <Card><CardContent className="flex flex-wrap items-center gap-2 p-3"><Badge>{selectedIds.length} valda</Badge><Button size="sm" variant="outline" onClick={() => update.mutate({ ids: selectedIds, status: 'packed' })}>Markera packade</Button><Button size="sm" onClick={() => update.mutate({ ids: selectedIds, status: 'picked_up' })}>Markera hämtade</Button></CardContent></Card>}
    {unpaidPickups.length > 0 && (
      <Card className="border-warning/40 bg-warning/5">
        <CardContent className="space-y-3 p-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-warning" />
            <h3 className="font-serif text-base">Hämtat – väntar på betalning</h3>
            <Badge variant="secondary">{unpaidPickups.length}</Badge>
          </div>
          <p className="text-xs text-muted-foreground">Påminnelser går ut automatiskt 2 dagar efter hämtning och sedan varannan dag (max 4 ggr). Du kan också skicka manuellt.</p>
          <div className="space-y-2">
            {unpaidPickups.map((b) => {
              const amount = bookingTotal(b,listing);
              const reminders = Number(b.payment_reminder_count || 0);
              const lastSent = b.payment_reminder_last_sent_at;
              const token = b.egg_sale_booking_tokens?.token;
              const url = token ? `${window.location.origin}/bestallning/${token}` : null;
              return (
                <div key={b.id} className="flex flex-col gap-2 rounded-xl border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{b.customer_name} <span className="text-muted-foreground font-normal">· {b.packs} kartor · {kr(amount)}</span></p>
                    <p className="text-xs text-muted-foreground">
                      Hämtad {dt(b.picked_up_at)}
                      {b.customer_email ? <> · <span>{b.customer_email}</span></> : <> · <span className="text-destructive">Ingen e-post</span></>}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {reminders === 0 ? 'Ingen påminnelse skickad än.' : `${reminders} påminnelse${reminders > 1 ? 'r' : ''} skickad${reminders > 1 ? 'a' : ''}${lastSent ? ` · senast ${dt(lastSent)}` : ''}`}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!b.customer_email || sendReminder.isPending}
                      onClick={() => sendReminder.mutate(b.id)}
                    >
                      <BellRing className="mr-1 h-3.5 w-3.5" />Skicka påminnelse
                    </Button>
                    <Button
                      size="sm"
                      disabled={update.isPending}
                      onClick={() => update.mutate({ ids: [b.id], status: 'picked_up', paymentStatus: 'paid' })}
                    >
                      <CheckCircle2 className="mr-1 h-3.5 w-3.5" />Markera som betald
                    </Button>
                    {url && (
                      <Button size="icon" variant="ghost" className="h-8 w-8" asChild>
                        <a href={url} target="_blank" rel="noreferrer" aria-label="Öppna orderlänk"><ExternalLink className="h-3.5 w-3.5" /></a>
                      </Button>
                    )}
                    {b.customer_email && (
                      <Button size="icon" variant="ghost" className="h-8 w-8" asChild>
                        <a href={`mailto:${b.customer_email}`} aria-label="Mejla kunden"><Mail className="h-3.5 w-3.5" /></a>
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    )}
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
      {STATUS_COLUMNS.map((column) => <section key={column.key} className="min-h-40 rounded-2xl border bg-muted/20 p-2.5"><div className="mb-2 flex items-center justify-between"><h3 className="font-serif">{column.label}</h3><Badge variant="secondary">{groups[column.key].length}</Badge></div><div className="space-y-2">{groups[column.key].map((booking: Row) => {
        const token = booking.egg_sale_booking_tokens?.token;
        const url = token ? `${window.location.origin}/bestallning/${token}` : null;
        return <Card key={booking.id} ref={booking.id === bookingId ? currentCard : undefined}
          tabIndex={booking.id === bookingId ? -1 : undefined} role="group" aria-label={`Bokning för ${booking.customer_name}`}
          className={booking.id === bookingId ? 'ring-2 ring-primary' : undefined}><CardContent className="space-y-2 p-3"><div className="flex gap-2"><Checkbox aria-label={`Välj bokning för ${booking.customer_name}`} checked={selected.has(booking.id)} onCheckedChange={() => toggle(booking.id)} /><div className="min-w-0"><p className="truncate text-sm font-medium">{booking.customer_name}</p><p className="text-xs text-muted-foreground">{booking.packs} kartor · {kr(bookingTotal(booking,listing))}</p><p className="text-xs text-muted-foreground">{dt(booking.egg_sale_pickup_slots?.starts_at)}</p></div></div>{booking.customer_message && <p className="line-clamp-2 text-xs italic text-muted-foreground">”{booking.customer_message}”</p>}<BookingStatusActions bookingId={booking.id} status={booking.status} paymentStatus={booking.payment_status} busy={update.isPending} onChange={(id, status, paymentStatus) => update.mutate({ ids: [id], status, paymentStatus })} />{url && <div className="flex gap-1"><Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => navigator.clipboard.writeText(url).then(() => toast({ title: 'Orderlänken är kopierad' }))}><Copy className="h-3.5 w-3.5" /></Button><Button size="icon" variant="ghost" className="h-7 w-7" asChild><a href={url} target="_blank" rel="noreferrer"><ExternalLink className="h-3.5 w-3.5" /></a></Button></div>}</CardContent></Card>;
      })}</div></section>)}
    </div>
  </div>;
}

function SlotsPanel({ listing }: { listing: Row }) {
  const qc = useQueryClient();
  const [date, setDate] = useState('');
  const [from, setFrom] = useState('09:00');
  const [to, setTo] = useState('12:00');
  const [max, setMax] = useState('5');
  const { data: slots = [] } = useQuery<Row[]>({ queryKey: ['dash-slots', listing.id], queryFn: async () => { const { data, error } = await (supabase as any).from('egg_sale_pickup_slots').select('*').eq('listing_id', listing.id).order('starts_at'); if (error) throw error; return data || []; } });
  const create = useMutation({ mutationFn: async () => { const userId = await currentUserId(); const { error } = await (supabase as any).from('egg_sale_pickup_slots').insert({ listing_id: listing.id, seller_user_id: userId, starts_at: new Date(`${date}T${from}`).toISOString(), ends_at: new Date(`${date}T${to}`).toISOString(), max_bookings: Math.max(1, Number(max)) }); if (error) throw error; }, onSuccess: () => { qc.invalidateQueries({ queryKey: ['dash-slots', listing.id] }); toast({ title: 'Tiden är skapad' }); } });
  return <div className="space-y-3"><Card><CardContent className="grid gap-2 p-4 sm:grid-cols-4"><div><Label>Datum</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div><div><Label>Från</Label><Input type="time" value={from} onChange={(e) => setFrom(e.target.value)} /></div><div><Label>Till</Label><Input type="time" value={to} onChange={(e) => setTo(e.target.value)} /></div><div><Label>Max bokningar</Label><Input type="number" min="1" value={max} onChange={(e) => setMax(e.target.value)} /></div><Button className="sm:col-span-4" disabled={!date || create.isPending} onClick={() => create.mutate()}><Plus className="mr-1 h-4 w-4" />Skapa tid</Button></CardContent></Card>{slots.map((slot) => <Card key={slot.id}><CardContent className="flex justify-between p-3"><span><Clock className="mr-1 inline h-4 w-4" />{dt(slot.starts_at)} · {slot.current_bookings}/{slot.max_bookings}</span><Badge variant={slot.current_bookings >= slot.max_bookings ? 'destructive' : 'secondary'}>{slot.current_bookings >= slot.max_bookings ? 'Full' : 'Ledig'}</Badge></CardContent></Card>)}</div>;
}

function WaitlistPanel({ listing }: { listing: Row }) {
  const qc = useQueryClient();
  const { data: entries = [], error: entriesError } = useQuery<Row[]>({ queryKey: ['dash-waitlist', listing.id], queryFn: async () => { const { data, error } = await (supabase as any).from('egg_sale_waitlist').select('*').eq('listing_id', listing.id).order('created_at'); if (error) throw error; return data || []; } });
  const offer = useMutation({
    mutationFn: async () => {
      const { data, error } = await (supabase as any).rpc('create_next_waitlist_offer', { p_listing_id: listing.id, p_packs: 1 });
      if (error) throw error;
      if (data && data.ok === false) {
        if (data.reason === 'empty') throw new Error('Det finns ingen i kö att erbjuda just nu.');
        throw new Error(data.reason || 'Erbjudandet kunde inte skapas.');
      }
      return data;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['dash-waitlist', listing.id] }); toast({ title: 'Erbjudandet är skapat', description: 'Det gäller i 45 minuter.' }); },
    onError: (error: Error) => toast({ title: 'Kunde inte skapa erbjudande', description: error.message, variant: 'destructive' })
  });
  const hasWaiting = entries.some((entry) => !entry.status || entry.status === 'waiting');
  return <div className="space-y-3">{entriesError && <Card><CardContent className="p-4 text-sm text-destructive">Kunde inte ladda väntelistan. Försök igen om en stund.</CardContent></Card>}<Button onClick={() => offer.mutate()} disabled={offer.isPending || !hasWaiting}>{offer.isPending ? 'Skapar erbjudande…' : 'Erbjud nästa person ägg'}</Button>{entries.length === 0 ? <Card><CardContent className="p-6 text-center text-muted-foreground">Väntelistan är tom.</CardContent></Card> : entries.map((entry, index) => <Card key={entry.id}><CardContent className="flex items-start justify-between gap-3 p-4"><div><p className="font-medium">{index + 1}. {entry.customer_name ?? 'Okänd'}</p><p className="text-xs text-muted-foreground">{entry.packs_wanted ?? 0} kartor · {entry.customer_email || entry.customer_phone || 'Ingen kontaktuppgift'}</p>{entry.offer_expires_at && <p className="text-xs text-amber-700">Erbjudande till {dt(entry.offer_expires_at)}</p>}</div><Badge variant="outline">{entry.status || 'waiting'}</Badge></CardContent></Card>)}</div>;
}

function SubscriptionsPanel({ listing }: { listing: Row }) {
  const qc = useQueryClient();
  const { data: subscriptions = [], error: subsError } = useQuery<Row[]>({ queryKey: ['dash-subs', listing.id], queryFn: async () => { const { data, error } = await (supabase as any).from('egg_sale_subscriptions').select('*').eq('listing_id', listing.id).order('created_at', { ascending: false }); if (error) throw error; return data || []; } });
  const action = useMutation({
    mutationFn: async ({ id, kind }: { id: string; kind: 'pause' | 'resume' | 'cancel' | 'skip' }) => {
      if (kind === 'pause') {
        const { error } = await (supabase as any).rpc('pause_egg_subscription', { p_subscription_id: id, p_paused_until: null });
        if (error) throw error;
      } else if (kind === 'resume') {
        const { error } = await (supabase as any).rpc('resume_egg_subscription', { p_subscription_id: id });
        if (error) throw error;
      } else if (kind === 'cancel') {
        const { error } = await (supabase as any).rpc('cancel_egg_subscription', { p_subscription_id: id, p_reason: null });
        if (error) throw error;
      } else {
        const { error } = await (supabase as any).from('egg_sale_subscriptions').update({ skip_next: true, updated_at: new Date().toISOString() }).eq('id', id).eq('listing_id', listing.id);
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['dash-subs', listing.id] }),
    onError: (error: Error) => toast({ title: 'Kunde inte uppdatera abonnemanget', description: error.message, variant: 'destructive' })
  });
  return <div className="space-y-2">{subsError && <Card><CardContent className="p-4 text-sm text-destructive">Kunde inte ladda abonnemangen. Försök igen om en stund.</CardContent></Card>}{subscriptions.length === 0 ? <Card><CardContent className="p-6 text-center text-muted-foreground">Inga abonnemang ännu.</CardContent></Card> : subscriptions.map((subscription) => <Card key={subscription.id}><CardContent className="space-y-2 p-4"><div className="flex justify-between gap-2"><div><p className="font-medium">{subscription.customer_name ?? 'Okänd'}</p><p className="text-xs text-muted-foreground">{subscription.packs ?? 0} kartor · {subscription.frequency ?? '—'} · nästa {subscription.next_run_at ? dt(subscription.next_run_at) : '—'}</p>{subscription.skip_next && <p className="text-xs text-amber-700">Hoppar över nästa</p>}</div><Badge variant={subscription.status === 'active' ? 'default' : 'secondary'}>{subscription.status ?? 'okänd'}</Badge></div><div className="flex flex-wrap gap-2">{subscription.status === 'active' ? <Button size="sm" variant="outline" disabled={action.isPending} onClick={() => action.mutate({ id: subscription.id, kind: 'pause' })}><Pause className="mr-1 h-3.5 w-3.5" />Pausa</Button> : subscription.status !== 'cancelled' && <Button size="sm" disabled={action.isPending} onClick={() => action.mutate({ id: subscription.id, kind: 'resume' })}><Play className="mr-1 h-3.5 w-3.5" />Aktivera</Button>}{subscription.status !== 'cancelled' && <><Button size="sm" variant="outline" disabled={action.isPending || !!subscription.skip_next} onClick={() => action.mutate({ id: subscription.id, kind: 'skip' })}>Hoppa över nästa</Button><Button size="sm" variant="ghost" disabled={action.isPending} onClick={() => action.mutate({ id: subscription.id, kind: 'cancel' })}>Avsluta</Button></>}</div></CardContent></Card>)}</div>;
}

function StatsPanel({ listing }: { listing: Row }) {
  const [days, setDays] = useState(30);
  const { data: bookings = [], isLoading: bLoading } = useQuery<Row[]>({
    queryKey: ['dash-stats-bookings', listing.id],
    queryFn: async () => {
      const { data,error } = await (supabase as any)
        .from('public_egg_sale_bookings')
        .select('*')
        .eq('listing_id', listing.id);
      if(error)throw error;
      return data || [];
    },
  });

  const { data: viewStats, isLoading: vLoading } = useQuery<{ views: number; unique_visitors: number } | null>({
    queryKey: ['dash-stats-views', listing.id, days],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('get_egg_sale_listing_stats', { p_listing_id: listing.id, p_days: days });
      if (error) throw error;
      return data || { views: 0, unique_visitors: 0 };
    },
  });

  const since = useMemo(() => Date.now() - days * 24 * 60 * 60 * 1000, [days]);
  const inWindow = useMemo(() => bookings.filter((b) => new Date(b.created_at).getTime() >= since), [bookings, since]);
  const eggsPerPack = Number(listing.eggs_per_pack || 0);

  const active = inWindow.filter((b) => !['cancelled', 'refunded'].includes(b.status));
  const paid = active.filter((b) => b.payment_status === 'paid');
  const pickedUp = active.filter((b) => b.status === 'picked_up');
  const cancelled = inWindow.filter((b) => b.status === 'cancelled' || b.cancelled_at);
  const pendingPay = active.filter(isEggPaymentDue);
  const revenue = paid.reduce((sum, b) => sum + bookingTotal(b,listing), 0);
  const pendingValue = pendingPay.reduce((sum, b) => sum + bookingTotal(b,listing), 0);
  const totalPacks = active.reduce((sum, b) => sum + Number(b.packs || 0), 0);
  const eggs = pickedUp.reduce((sum, b) => sum + Number(b.packs || 0) * eggsPerPack, 0);
  const avgOrder = active.length > 0 ? revenue / Math.max(paid.length, 1) : 0;

  const views = viewStats?.views ?? 0;
  const visitors = viewStats?.unique_visitors ?? 0;
  const conversion = visitors > 0 ? Math.round((active.length / visitors) * 1000) / 10 : 0;

  // 14-day mini sparkline of bookings
  const last14 = useMemo(() => {
    const today = localCalendarDate(new Date());
    const buckets: { date: string; count: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      buckets.push({ date: addDaysIso(today, -i)!, count: 0 });
    }
    bookings.forEach((b) => {
      const key = localCalendarDate(b.created_at);
      const bucket = buckets.find((x) => x.date === key);
      if (bucket) bucket.count += 1;
    });
    return buckets;
  }, [bookings]);
  const maxDay = Math.max(1, ...last14.map((x) => x.count));

  if (bLoading || vLoading) return <Card><CardContent className="p-6">Laddar statistik…</CardContent></Card>;

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-center gap-2 p-3">
          <span className="text-sm text-muted-foreground mr-1">Tidsperiod:</span>
          {[7, 30, 90].map((d) => (
            <Button key={d} size="sm" variant={days === d ? 'default' : 'outline'} onClick={() => setDays(d)}>
              {d} dagar
            </Button>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Besökare</p><p className="font-serif text-3xl">{visitors.toLocaleString('sv-SE')}</p><p className="text-[11px] text-muted-foreground mt-1">{views.toLocaleString('sv-SE')} sidvisningar</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Bokningar</p><p className="font-serif text-3xl">{active.length}</p><p className="text-[11px] text-muted-foreground mt-1">{conversion}% av besökare bokar</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Betald omsättning</p><p className="font-serif text-3xl">{kr(revenue)}</p><p className="text-[11px] text-muted-foreground mt-1">{paid.length} betalda order</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Värde att fakturera</p><p className="font-serif text-3xl">{kr(pendingValue)}</p><p className="text-[11px] text-muted-foreground mt-1">{pendingPay.length} obetalda</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Kartor sålda</p><p className="font-serif text-3xl">{totalPacks}</p><p className="text-[11px] text-muted-foreground mt-1">{pickedUp.length} hämtade</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Hämtade ägg</p><p className="font-serif text-3xl">{eggs}</p><p className="text-[11px] text-muted-foreground mt-1">{eggsPerPack} ägg/karta</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Snittorder</p><p className="font-serif text-3xl">{kr(avgOrder)}</p><p className="text-[11px] text-muted-foreground mt-1">per betald bokning</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Avbokade</p><p className="font-serif text-3xl">{cancelled.length}</p><p className="text-[11px] text-muted-foreground mt-1">i vald period</p></CardContent></Card>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-serif text-base">Bokningar senaste 14 dagarna</h3>
            <span className="text-xs text-muted-foreground">Totalt {last14.reduce((s, x) => s + x.count, 0)}</span>
          </div>
          <div className="flex items-end gap-1 h-24">
            {last14.map((b) => (
              <div key={b.date} className="flex-1 flex flex-col items-center justify-end" title={`${b.date}: ${b.count}`}>
                <div className="w-full rounded-t bg-primary/70" style={{ height: `${(b.count / maxDay) * 100}%`, minHeight: b.count > 0 ? '4px' : '1px' }} />
              </div>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-muted-foreground">
            <span>{last14[0]?.date.slice(5)}</span>
            <span>{last14[last14.length - 1]?.date.slice(5)}</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
