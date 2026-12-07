import { publicEggSaleTitle, publicEggSaleDescription } from '@/lib/publicEggSaleMetadata.mjs';
import { atomicEggOrdersEnabled } from '@/lib/eggSalePricing';
import ExternalEmbedGate from '@/components/ExternalEmbedGate';
import { useEffect, useMemo, useState, useRef, type CSSProperties, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { useSeo } from '@/hooks/useSeo';
import { ArrowDown, ArrowRight, BellRing, Check, CheckCircle2, Copy, Egg, Loader2, MapPin, Minus, Navigation, Plus, Repeat, Share2, ShieldCheck, Star, Wallet } from 'lucide-react';
import { normalizeSections, normalizeTheme } from '@/lib/eggSaleTheme';
import { CustomSectionsRenderer } from '@/components/egg-sales/CustomSectionsRenderer';
import SwishQR from '@/components/egg-sales/SwishQR';
import { useIsMobile } from '@/hooks/use-mobile';
import { formatTierRange, getPricePerPack, normalizeTiers } from '@/lib/eggSalePricing';
import EggAlertSignup from '@/components/marketing/EggAlertSignup';
import { trackEvent } from '@/lib/analytics';
import { isPublicEggSaleListing } from '@/lib/sitemapPolicy';
import './public-egg-sale.css';

function getParam(params: URLSearchParams, key: string, fallback = '') { return params.get(key)?.trim() || fallback; }
async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); toast({ title: 'Kopierat' }); }
  catch { toast({ title: 'Kunde inte kopiera', description: 'Markera och kopiera uppgifterna på sidan.', variant: 'destructive' }); }
}
function asKr(v: unknown, fallback = '') { const n = Number(v); return Number.isFinite(n) && n >= 0 ? `${n.toLocaleString('sv-SE', { maximumFractionDigits: 2 })} kr` : fallback; }
function positivePrice(v: unknown) { const n = Number(String(v ?? '').replace(/[^\d.,-]/g, '').replace(',', '.')); return Number.isFinite(n) && n >= 0 ? n : 0; }
function errorText(error: unknown) { return error && typeof error === 'object' && 'message' in error ? String(error.message) : 'Försök igen om en stund.'; }
function slotLabel(slot: any) {
  const start = new Date(slot.starts_at).toLocaleString('sv-SE', { timeZone: 'Europe/Stockholm', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const end = new Date(slot.ends_at).toLocaleTimeString('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' });
  return `${start}–${end}${slot.label ? ` · ${slot.label}` : ''}`;
}
function formatRelativeSv(iso: string): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return '';
  const diffMin = Math.max(0, Math.floor((Date.now() - then) / 60000));
  if (diffMin < 1) return 'nyss';
  if (diffMin < 60) return `${diffMin} min sedan`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `${diffH} ${diffH === 1 ? 'timme' : 'timmar'} sedan`;
  const diffD = Math.floor(diffH / 24);
  if (diffD < 7) return `${diffD} ${diffD === 1 ? 'dag' : 'dagar'} sedan`;
  const diffW = Math.floor(diffD / 7);
  return `${diffW} ${diffW === 1 ? 'vecka' : 'veckor'} sedan`;
}

export default function PublicEggSaleV3() {
  const { slug } = useParams<{ slug?: string }>();
  return <PublicEggSalePage key={slug || 'preview'} />;
}

function PublicEggSalePage() {
  const [params] = useSearchParams();
  const { slug } = useParams<{ slug?: string }>();
  const qc = useQueryClient();
  const shouldLoadSlug = Boolean(slug && slug !== 'agg');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [packs, setPacks] = useState('1');
  const [pickupSlotId, setPickupSlotId] = useState<string>('');
  const [pickupPersonName, setPickupPersonName] = useState('');
  const [pickupPersonPhone, setPickupPersonPhone] = useState('');
  const [otherPickup, setOtherPickup] = useState(false);
  const [wlName, setWlName] = useState('');
  const [wlEmail, setWlEmail] = useState('');
  const [wlPhone, setWlPhone] = useState('');
  const [wlPacks, setWlPacks] = useState('1');
  const [swishConfirm, setSwishConfirm] = useState(false);
  const [bookingConfirm, setBookingConfirm] = useState(false);
  const [receipt,setReceipt]=useState<{id?:string;reference?:string;token?:string;packs:number;total_price_sek:number;eggs_per_pack:number;pickup_label?:string}|null>(null);
  const requestAttempt=useRef<{key:string;id:string}|null>(null);
  const submissionLocks = useRef({ booking: false, waitlist: false, subscription: false });
  const receiptRef = useRef<HTMLDivElement>(null);
  const [waitlistSubmitted, setWaitlistSubmitted] = useState(false);
  const [subscriptionSubmitted, setSubscriptionSubmitted] = useState(false);
  const [subFreq, setSubFreq] = useState<'weekly' | 'biweekly' | 'monthly'>('weekly');
  const isMobile = useIsMobile();
  const [subPacks, setSubPacks] = useState('1');
  const [subName, setSubName] = useState('');
  const [subEmail, setSubEmail] = useState('');
  const [subPhone, setSubPhone] = useState('');
  const [showSub, setShowSub] = useState(false);
  const [expiryCheck, setExpiryCheck] = useState(0);

  const { data: loadedListing, isLoading: queryLoading, isError: listingError, refetch: refetchListing } = useQuery({
    queryKey: ['public-egg-sale-listing-v3', slug],
    enabled: shouldLoadSlug,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from('public_egg_sale_listings').select('id,user_id,slug,title,description,image_url,packs_available,eggs_per_pack,price_per_pack,location,pickup_info,contact_info,swish_number,swish_name,swish_message,p6_price,p12_price,p30_price,is_active,reserved_packs,sold_out_manually,created_at,updated_at,stock_packs,latitude,longitude,listing_kind,verified_at,expires_at,theme,sections,price_tiers,reko_enabled,reko_group_name,reko_pickup_location,reko_next_pickup_at,reko_recurring_biweekly').eq('slug', slug).eq('is_active', true).maybeSingle();
      if (error) throw error;
      return data;
    },
    staleTime: 30_000,
  });
  const listingIsPublic = isPublicEggSaleListing(loadedListing);
  // An accepted receipt remains accessible after expiry; new requests do not.
  const listing = listingIsPublic || receipt ? loadedListing : null;
  const isLoading = shouldLoadSlug && queryLoading;

  useEffect(() => {
    const remainingMs = Date.parse(loadedListing?.expires_at || '') - Date.now();
    if (!Number.isFinite(remainingMs) || remainingMs <= 0) return;
    const timer = window.setTimeout(() => setExpiryCheck(value => value + 1), Math.min(remainingMs, 2_147_483_647));
    return () => window.clearTimeout(timer);
  }, [loadedListing?.expires_at, expiryCheck]);

  const { data: bookedPacks = 0 } = useQuery({
    queryKey: ['public-egg-sale-reserved-packs-v3', listing?.id],
    enabled: Boolean(listing?.id),
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('get_public_egg_sale_reserved_packs', { p_listing_id: listing.id });
      if (error) return 0;
      return Number(data) || 0;
    },
    staleTime: 15_000,
  });

  const { data: socialProof } = useQuery<{ bookings_today: number; last_booked_at: string | null }>({
    queryKey: ['public-egg-sale-social-proof-v3', listing?.id],
    enabled: Boolean(listing?.id),
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('get_public_egg_sale_social_proof', { p_listing_id: listing.id });
      if (error) return { bookings_today: 0, last_booked_at: null };
      const row = Array.isArray(data) ? data[0] : data;
      return { bookings_today: Number(row?.bookings_today) || 0, last_booked_at: row?.last_booked_at || null };
    },
    staleTime: 30_000,
  });

  const { data: publicReviews = [] } = useQuery({
    queryKey: ['public-egg-sale-reviews-v3', listing?.id],
    enabled: Boolean(listing?.id),
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('egg_sale_reviews')
        .select('id, customer_name, rating, comment, created_at')
        .eq('listing_id', listing.id)
        .eq('is_published', true)
        .order('created_at', { ascending: false })
        .limit(20);
      return data || [];
    },
    staleTime: 60_000,
  });

  const { data: slots = [] } = useQuery<any[]>({
    queryKey: ['public-egg-sale-slots-v3', listing?.id],
    enabled: Boolean(listing?.id),
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('egg_sale_pickup_slots')
        .select('*')
        .eq('listing_id', listing.id)
        .eq('is_active', true)
        .gte('starts_at', new Date().toISOString())
        .order('starts_at', { ascending: true });
      return data || [];
    },
    staleTime: 30_000,
  });

  const { data: isVerified = false } = useQuery({
    queryKey: ['public-egg-sale-verified-v3', listing?.user_id],
    enabled: Boolean(listing?.user_id),
    queryFn: async () => {
      const { data } = await (supabase as any).rpc('is_verified_egg_seller', { _seller_id: listing.user_id });
      return Boolean(data);
    },
    staleTime: 5 * 60_000,
  });

  const theme = useMemo(() => normalizeTheme(listing?.theme), [listing?.theme]);
  const sections = useMemo(() => normalizeSections(listing?.sections), [listing?.sections]);
  const accent = theme.accent || '#3A6B35';
  const headerStyle = theme.headerStyle || 'classic';
  const accentRgb = /^#[\da-f]{6}$/i.test(accent) ? [1, 3, 5].map(i => parseInt(accent.slice(i, i + 2), 16)) : [58, 107, 53];
  const accentInk = accentRgb[0] * .299 + accentRgb[1] * .587 + accentRgb[2] * .114 > 160 ? '#192d23' : '#fffdf8';
  const sectionAccent = '#' + accentRgb.map(channel => Math.round(theme.bg === 'dark' ? channel * .4 + 248 * .6 : accentInk === '#192d23' ? channel * .6 : channel).toString(16).padStart(2, '0')).join('');

  const sale = useMemo(() => {
    if (listing) return {
      id: listing.id, sellerUserId: listing.user_id,
      title: theme.headline || listing.title || 'Färska ägg till salu',
      description: theme.tagline || listing.description || 'Färska ägg från lokal hönsgård.',
      imageUrl: theme.coverUrl || listing.image_url || '',
      packs: Number(listing.packs_available ?? 1), size: String(listing.eggs_per_pack || 12), price: String(Number(listing.price_per_pack ?? 60)), location: listing.location || 'Lokalt område', pickup: listing.pickup_info || 'Hämtning efter överenskommelse', contact: listing.contact_info || 'Kontakta säljaren', swish: listing.swish_number || '', swishName: listing.swish_name || '', swishMsg: listing.swish_message || 'Ägg', p6: listing.p6_price == null ? '' : asKr(listing.p6_price), p12: listing.p12_price == null ? '' : asKr(listing.p12_price), p30: listing.p30_price == null ? '' : asKr(listing.p30_price), soldOut: Boolean(listing.sold_out_manually)
    };
    const price = getParam(params, 'price', '60');
    return { id: null, sellerUserId: null, title: getParam(params, 'title', 'Färska ägg till salu'), description: getParam(params, 'desc', 'Färska ägg från lokal hönsgård.'), imageUrl: getParam(params, 'image', ''), packs: Number(getParam(params, 'packs', '6')) || 6, size: getParam(params, 'size', '12'), price, location: getParam(params, 'location', 'Lokalt område'), pickup: getParam(params, 'pickup', 'Hämtning efter överenskommelse'), contact: getParam(params, 'contact', 'Kontakta säljaren'), swish: getParam(params, 'swish', ''), swishName: getParam(params, 'swishName', ''), swishMsg: getParam(params, 'swishMsg', 'Ägg'), p6: getParam(params, 'p6', ''), p12: getParam(params, 'p12', price), p30: getParam(params, 'p30', ''), soldOut: false };
  }, [listing, params, theme]);

  const basketPacks = useQuery({queryKey:['public-basket-packs',listing?.id],enabled:!!listing?.id,refetchInterval:20000,queryFn:async()=>{
    const {data,error}=await supabase.rpc('basket_listing_packs',{p_listing:listing!.id});
    if(error) throw error;
    return data;
  }});
  const listingRemaining = Math.max(0,sale.packs-bookedPacks);
  const remaining = basketPacks.data == null ? listingRemaining : Math.min(listingRemaining,basketPacks.data);
  const isSoldOut = sale.soldOut || remaining <= 0;
  const reko = listing?.reko_enabled ? {
    group: listing.reko_group_name || 'REKO',
    location: listing.reko_pickup_location || '',
    nextAt: listing.reko_next_pickup_at ? new Date(listing.reko_next_pickup_at) : null,
  } : null;
  const rekoDateLabel = reko?.nextAt ? reko.nextAt.toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm', weekday: 'short', day: 'numeric', month: 'short' }) : '';
  const rekoTimeLabel = reko?.nextAt ? reko.nextAt.toLocaleTimeString('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' }) : '';
  const tiers = useMemo(() => normalizeTiers(listing?.price_tiers), [listing?.price_tiers]);
  const tierRows = useMemo(
    () => tiers.map((t) => ({ label: formatTierRange(t), price: `${asKr(t.price_per_pack)} / karta` })),
    [tiers],
  );
  const sizeRows = [
    sale.p6 && sale.size !== '6' ? { label: '6-pack', price: sale.p6 } : null,
    sale.p12 && sale.size !== '12' ? { label: '12-pack', price: sale.p12 } : null,
    sale.p30 && sale.size !== '30' ? { label: '30-pack', price: sale.p30 } : null,
  ].filter(Boolean) as { label: string; price: string }[];
  const basePricePerPack = listing ? Number(listing.price_per_pack ?? 0) : positivePrice(sale.price);
  const packCount = Number.isInteger(Number(packs)) && Number(packs) > 0 ? Number(packs) : 0;
  const pricePerPack = tiers.length ? getPricePerPack(packCount, tiers, basePricePerPack) : basePricePerPack;
  const orderTotal = Math.round(packCount * pricePerPack * 100)/100;
  const startingPrice = getPricePerPack(1, tiers, basePricePerPack);
  const shareText = reko
    ? `🥚 Färska ägg – utlämning via ${reko.group}${reko.nextAt ? ` ${rekoDateLabel} kl ${rekoTimeLabel}` : ''}${reko.location ? ` (${reko.location})` : ''}\n\n${sale.description}\n\n${sale.size}-pack: ${asKr(startingPrice)} · ${remaining} kartor kvar\n\nBoka och läs mer: ${typeof window !== 'undefined' ? window.location.href : ''}`
    : `${sale.title}\n\n${sale.description}\n\n${sale.size}-pack: ${asKr(startingPrice)}\n${remaining} kartor kvar\nHämtas: ${sale.location}\n${sale.pickup}`;
  const paymentPacks = receipt?.packs ?? packCount;
  const swishAmount = receipt?.total_price_sek ?? orderTotal;
  const swishMsgFull = `${sale.swishMsg || 'Ägg'} ${receipt?.reference || `${paymentPacks}x${sale.size}-pack`}`.slice(0, 50);
  const swishPayee = (sale.swish || '').replace(/\D/g, '');
  const swishDeepLink = sale.swish
    ? `swish://payment?data=${encodeURIComponent(
        JSON.stringify({
          version: 1,
          payee: { value: swishPayee, editable: false },
          amount: { value: swishAmount, editable: true },
          message: { value: swishMsgFull, editable: true },
        }),
      )}`
    : '';
  const openSwish = () => {
    if (!swishDeepLink) return;
    setSwishConfirm(true);
    if (isMobile) window.location.href = swishDeepLink;
  };

  const bookingMutation = useMutation({
    mutationFn: async () => {
      if (!listing?.id || !listing?.user_id) throw new Error('Den här säljlistan kan inte ta emot förfrågningar just nu.');
      if (!isPublicEggSaleListing(listing)) throw new Error('Säljsidan har gått ut.');
      const packAmount = Number(packs);
      if(!Number.isInteger(packAmount)||packAmount<1||packAmount>1000)throw new Error('Ange ett helt antal kartor mellan 1 och 1 000.');
      if (!name.trim()) throw new Error('Skriv ditt namn.');
      if (!phone.trim()) throw new Error('Skriv ditt telefonnummer.');
      if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) throw new Error('Skriv en giltig e-postadress.');
      if (packAmount > remaining) throw new Error(`Det finns bara ${remaining} kartor kvar.`);
      if (slots.length > 0 && !pickupSlotId) throw new Error('Välj en hämtningstid.');
      if (otherPickup && !pickupPersonName.trim()) throw new Error('Skriv namnet på den som hämtar.');
      const payload: any = {
        listing_id: listing.id, seller_user_id: listing.user_id,
        customer_name: name.trim(), customer_phone: phone.trim(), customer_email: email.trim(),
        customer_message: message.trim() || null, packs: packAmount, status: 'reserved',
      };
      if (pickupSlotId) payload.pickup_slot_id = pickupSlotId;
      if (otherPickup && pickupPersonName.trim()) {
        payload.pickup_person_name = pickupPersonName.trim();
        payload.pickup_person_phone = pickupPersonPhone.trim() || null;
      }
      const customer={name:name.trim(),phone:phone.trim(),email:email.trim(),message:message.trim(),pickup_name:payload.pickup_person_name||'',pickup_phone:payload.pickup_person_phone||''};
      const request={p_listing_id:listing.id,p_customer:customer,p_packs:packAmount,p_expected_total:orderTotal,p_slot:pickupSlotId||null};
      const key=JSON.stringify(request);
      if(requestAttempt.current?.key!==key)requestAttempt.current={key,id:crypto.randomUUID()};
      let inserted:any;
      trackEvent('Egg Booking Started');
      try {
        if(atomicEggOrdersEnabled){
          const {data,error}=await (supabase as any).rpc('create_egg_order',{...request,p_request_id:requestAttempt.current.id});
          if(error)throw error;
          if (!data || !Number.isFinite(Number(data.total_price_sek))) throw new Error('Bokningen kunde inte bekräftas. Försök igen med samma uppgifter.');
          inserted=data;
        }else{
          // Compatible with the existing anonymous INSERT policy: never request seller-only SELECT.
          if (basketPacks.data != null) {
            payload.basket_request_id = requestAttempt.current.id;
            payload.basket_amount = orderTotal;
          }
          const {error}=await (supabase as any).from('public_egg_sale_bookings').insert(payload);
          if(error)throw error;
          inserted={packs:packAmount,total_price_sek:orderTotal,eggs_per_pack:Number(sale.size)};
        }
      } catch (error) {
        trackEvent('Egg Booking Failed');
        throw error;
      }
      trackEvent('Egg Booking Created');
      // Notify the seller by email — fire and forget, never block the booking.
      // Only the booking_id is sent; the edge function reads all customer/pickup
      // data straight from the stored booking row.
      try {
        if (inserted?.id && !inserted.duplicate) {
          void supabase.functions.invoke('notify-seller-booking', {
            body: { booking_id: inserted.id },
          }).catch(notifyErr => console.warn('notify-seller-booking failed (non-blocking)', notifyErr));
        }
      } catch (notifyErr) {
        console.warn('notify-seller-booking failed (non-blocking)', notifyErr);
      }
      const selectedSlot = slots.find(slot => slot.id === pickupSlotId);
      return { ...inserted, packs: Number(inserted.packs), total_price_sek: Number(inserted.total_price_sek), eggs_per_pack: Number(inserted.eggs_per_pack), pickup_label: selectedSlot ? slotLabel(selectedSlot) : reko?.nextAt ? `${rekoDateLabel} kl ${rekoTimeLabel}${reko.location ? ` · ${reko.location}` : ''}` : sale.pickup };
    },
    onSuccess: async (confirmed) => {
      setReceipt(confirmed);requestAttempt.current=null;
      setName(''); setPhone(''); setEmail(''); setMessage(''); setPacks('1');
      setPickupSlotId(''); setPickupPersonName(''); setPickupPersonPhone(''); setOtherPickup(false);
      setBookingConfirm(true);
      await qc.invalidateQueries({queryKey:['public-basket-packs',listing?.id]});
      await qc.invalidateQueries({ queryKey: ['public-egg-sale-reserved-packs-v3', listing?.id] });
      await qc.invalidateQueries({ queryKey: ['public-egg-sale-slots-v3', listing?.id] });
    },
    onSettled: () => { submissionLocks.current.booking = false; },
  });

  const waitlistMutation = useMutation({
    mutationFn: async () => {
      if (!listing?.id || !listing?.user_id) throw new Error('Kan inte anmäla intresse just nu.');
      if (!isPublicEggSaleListing(listing)) throw new Error('Säljsidan har gått ut.');
      if (!wlName.trim()) throw new Error('Skriv ditt namn.');
      if (!wlEmail.trim() && !wlPhone.trim()) throw new Error('Lämna e-post eller telefon så vi kan höra av oss.');
      if (wlEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(wlEmail.trim())) throw new Error('Skriv en giltig e-postadress.');
      if (!Number.isInteger(Number(wlPacks)) || Number(wlPacks) < 1 || Number(wlPacks) > 1000) throw new Error('Ange ett helt antal kartor mellan 1 och 1 000.');
      const { error } = await (supabase as any).from('egg_sale_waitlist').insert({
        listing_id: listing.id,
        seller_user_id: listing.user_id,
        customer_name: wlName.trim(),
        customer_email: wlEmail.trim() || null,
        customer_phone: wlPhone.trim() || null,
        packs_wanted: Number(wlPacks),
      });
      if (error) throw error;
    },
    onSuccess: () => { setWlName(''); setWlEmail(''); setWlPhone(''); setWlPacks('1'); setWaitlistSubmitted(true); },
    onSettled: () => { submissionLocks.current.waitlist = false; },
  });

  const subscriptionMutation = useMutation({
    mutationFn: async () => {
      if (!listing?.id || !listing?.user_id) throw new Error('Abonnemang kan inte skapas just nu.');
      if (!isPublicEggSaleListing(listing)) throw new Error('Säljsidan har gått ut.');
      if (!subName.trim()) throw new Error('Skriv ditt namn.');
      if (!subEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(subEmail.trim())) throw new Error('Skriv en giltig e-postadress.');
      if (!Number.isInteger(Number(subPacks)) || Number(subPacks) < 1 || Number(subPacks) > 1000) throw new Error('Ange ett helt antal kartor mellan 1 och 1 000.');
      const intervalDays = subFreq === 'weekly' ? 7 : subFreq === 'biweekly' ? 14 : 30;
      const next = new Date(Date.now() + intervalDays * 24 * 60 * 60 * 1000).toISOString();
      const { error } = await (supabase as any).from('egg_sale_subscriptions').insert({
        listing_id: listing.id, seller_user_id: listing.user_id,
        customer_name: subName.trim(), customer_email: subEmail.trim(), customer_phone: subPhone.trim() || null,
        packs: Number(subPacks), frequency: subFreq, next_run_at: next, status: 'paused',
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setSubName(''); setSubEmail(''); setSubPhone(''); setSubPacks('1'); setShowSub(false);
      setSubscriptionSubmitted(true);
    },
    onSettled: () => { submissionLocks.current.subscription = false; },
  });

  const submit = (kind: 'booking' | 'waitlist' | 'subscription', event: FormEvent) => {
    event.preventDefault();
    if (submissionLocks.current[kind]) return;
    submissionLocks.current[kind] = true;
    ({ booking: bookingMutation, waitlist: waitlistMutation, subscription: subscriptionMutation })[kind].mutate();
  };

  useEffect(() => {
    if (bookingConfirm) receiptRef.current?.focus();
  }, [bookingConfirm]);

  // Realtime: uppdatera "kartor kvar" direkt när någon bokar/avbokar
  useEffect(() => {
    if (!listing?.id) return;
    const ch = supabase
      .channel(`egg-sale-${listing.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'public_egg_sale_bookings', filter: `listing_id=eq.${listing.id}` }, () => {
        qc.invalidateQueries({ queryKey: ['public-egg-sale-reserved-packs-v3', listing.id] });
        qc.invalidateQueries({ queryKey: ['public-egg-sale-slots-v3', listing.id] });
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'public_egg_sale_listings', filter: `id=eq.${listing.id}` }, () => {
        qc.invalidateQueries({ queryKey: ['public-egg-sale-listing-v3', slug] });
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [listing?.id, slug, qc]);

  // Google Maps-vägbeskrivning
  const mapsDirectionsUrl = useMemo(() => {
    if (!listing) return '';
    if (listing.latitude && listing.longitude) {
      return `https://www.google.com/maps/dir/?api=1&destination=${listing.latitude},${listing.longitude}`;
    }
    const target = `${listing.location || ''} ${listing.pickup_info || ''}`.trim();
    return target.length > 2 ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(target)}` : '';
  }, [listing]);

  const share = async () => { if (navigator.share) await navigator.share({ title: sale.title, text: shareText, url: window.location.href }).catch(() => undefined); else copy(`${shareText}\n\n${window.location.href}`); };

  // Per-page SEO + structured data for indexable listings
  const seoPath = slug ? `/s/${slug}` : '/s/agg';
  const publicLocation = listing?.location?.trim() || '';
  const seoTitle = slug ? publicEggSaleTitle(sale.title, publicLocation) : 'Färska ägg till salu | Hönsgården';
  const seoDescriptionRaw = sale.description?.replace(/\s+/g, ' ').trim() || 'Färska ägg från lokal hönsgård. Boka, hämta och betala enkelt via Hönsgården.';
  const seoDescription = publicEggSaleDescription(
    seoDescriptionRaw.length < 60
      ? `${seoDescriptionRaw} ${sale.size} ägg per karta för ${asKr(startingPrice)}.`
      : seoDescriptionRaw,
    publicLocation,
  );

  // Ensure absolute URLs (Schema.org requires absolute URIs for image / url)
  const toAbsolute = (u?: string | null) => {
    if (!u) return undefined;
    if (/^https?:\/\//i.test(u)) return u;
    if (u.startsWith('//')) return `https:${u}`;
    return `https://honsgarden.se${u.startsWith('/') ? '' : '/'}${u}`;
  };
  const seoOgImage = toAbsolute(sale.imageUrl) || 'https://honsgarden.se/og-image.jpg';
  const seoUrl = `https://honsgarden.se${seoPath}`;
  const sellerId = `${seoUrl}#seller`;
  const productId = `${seoUrl}#product`;
  const offerId = `${seoUrl}#offer`;

  const priceNumber = Math.max(0, startingPrice);
  const safePrice = String(priceNumber);

  const seoJsonLd = listingIsPublic && listing
    ? [
        {
          '@type': 'Product',
          '@id': productId,
          name: sale.title,
          description: seoDescriptionRaw,
          image: [seoOgImage],
          category: 'Mat & dryck > Ägg',
          sku: slug || listing.id,
          productID: slug || listing.id,
          brand: { '@type': 'Brand', name: 'Hönsgården' },
          offers: {
            '@type': 'Offer',
            '@id': offerId,
            url: seoUrl,
            priceCurrency: 'SEK',
            price: safePrice,
            availability: isSoldOut ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock',
            itemCondition: 'https://schema.org/NewCondition',
            areaServed: { '@type': 'Place', name: sale.location },
            seller: { '@id': sellerId },
            eligibleQuantity: { '@type': 'QuantitativeValue', value: 1, unitText: 'karta' },
          },
        },
        {
          '@type': 'LocalBusiness',
          '@id': sellerId,
          name: sale.title,
          description: `Lokal äggförsäljning i ${sale.location} via Hönsgården.`,
          image: [seoOgImage],
          url: seoUrl,
          priceRange: `${safePrice} SEK`,
          address: {
            '@type': 'PostalAddress',
            addressLocality: sale.location,
            addressCountry: 'SE',
          },
          areaServed: { '@type': 'Place', name: sale.location },
          makesOffer: { '@id': offerId },
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Hönsgården', item: 'https://honsgarden.se/' },
            { '@type': 'ListItem', position: 2, name: 'Äggförsäljning', item: 'https://honsgarden.se/salja-agg' },
            { '@type': 'ListItem', position: 3, name: sale.title, item: seoUrl },
          ],
        },
      ]
    : undefined;

  useSeo({
    title: seoTitle,
    description: seoDescription,
    path: seoPath,
    ogType: 'product',
    ogImage: seoOgImage,
    ogImageAlt: sale.title,
    noindex: !listingIsPublic, // previews and expired listings stay out of the index
    jsonLd: seoJsonLd,
  });

  if (isLoading) return <main className="egg-sale-page egg-sale-state" aria-busy="true"><Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /><p role="status">Hämtar säljsidan…</p></main>;
  if (shouldLoadSlug && !listing) return (
    <main className="egg-sale-page egg-sale-state">
      <Egg className="h-8 w-8" aria-hidden="true" />
      <h1>{listingError ? 'Säljsidan kunde inte laddas' : loadedListing?.expires_at ? 'Säljsidan har gått ut' : 'Säljsidan hittades inte'}</h1>
      <p>{listingError ? 'Kontrollera anslutningen och försök igen.' : loadedListing?.expires_at ? 'Den tar inte längre emot bokningar. Du kan hitta andra säljare på kartan.' : 'Den kan vara pausad, borttagen eller felstavad.'}</p>
      {listingError && <Button onClick={() => refetchListing()}>Försök igen</Button>}
      <Link to="/karta">Hitta ägg nära dig <ArrowRight size={16} aria-hidden="true" /></Link>
    </main>
  );

  const reviewCount = (publicReviews as any[]).length;
  const avgRating = reviewCount > 0 ? (publicReviews as any[]).reduce((sum, review) => sum + Number(review.rating || 0), 0) / reviewCount : 0;
  const pickupLocation = reko?.location || sale.location;
  const sellerHeading = (
    <div className="egg-sale-heading">
      {theme.logoUrl && <img className="egg-sale-logo" src={theme.logoUrl} alt="" width="48" height="48" />}
      <div>
        <p className="egg-sale-eyebrow"><MapPin size={14} aria-hidden="true" />{sale.location}</p>
        <h1>{sale.title}</h1>
      </div>
    </div>
  );
  const paymentDetails = sale.swish && (
    <details className="egg-sale-disclosure egg-sale-payment" open={swishConfirm || undefined}>
      <summary><Wallet size={16} aria-hidden="true" /> Betalning med Swish</summary>
      <div className="egg-sale-disclosure-body">
        <p>Stäm av tillgång och hämtning med säljaren innan du betalar.</p>
        <dl className="egg-sale-receipt-lines">
          <div><dt>Mottagare</dt><dd>{sale.swishName || sale.swish}</dd></div>
          {sale.swishName && <div><dt>Swishnummer</dt><dd>{sale.swish}</dd></div>}
          <div><dt>Belopp{receipt ? ' för bokningen' : ''}</dt><dd>{asKr(swishAmount)}</dd></div>
          <div><dt>Meddelande</dt><dd>{swishMsgFull}</dd></div>
        </dl>
        <div className="egg-sale-button-row">
          <Button type="button" className="egg-sale-primary" onClick={openSwish} disabled={!swishAmount}>
            <Wallet size={16} aria-hidden="true" /> {isMobile ? 'Öppna Swish' : 'Visa Swish-kod'}
          </Button>
          <Button type="button" variant="outline" onClick={() => copy(`Swish: ${sale.swish}\nBelopp: ${asKr(swishAmount)}\nMeddelande: ${swishMsgFull}`)}><Copy size={16} aria-hidden="true" /> Kopiera</Button>
        </div>
        {swishConfirm && (
          <div className="egg-sale-swish" role="status">
            {!isMobile && <SwishQR value={swishDeepLink} size={160} />}
            <p>{isMobile ? 'Kontrollera mottagare och belopp i Swish-appen.' : 'Skanna koden med Swish-appen och kontrollera uppgifterna.'} Betalningen godkänner du där. Säljaren bekräftar att den kommit fram.</p>
          </div>
        )}
      </div>
    </details>
  );

  return (
    <main id="main-content" className="egg-sale-page" data-background={theme.bg || 'cream'} data-header={headerStyle} style={{ '--theme-accent': accent, '--sale-button-ink': accentInk } as CSSProperties}>
      <div className="egg-sale-shell">
        <header className="egg-sale-masthead">
          <Link to="/salja-agg" className="egg-sale-brand">Agdas äggbod<span>En del av Hönsgården</span></Link>
          <button type="button" className="egg-sale-text-button" onClick={share}><Share2 size={16} aria-hidden="true" /> Dela sidan</button>
        </header>

        <div className="egg-sale-layout">
          <section className="egg-sale-story" aria-label="Om säljsidan">
            {headerStyle !== 'minimal' && sale.imageUrl && (
              <div className="egg-sale-cover">
                <img src={sale.imageUrl} alt={sale.title} loading="eager" decoding="async" />
                {headerStyle === 'hero' && sellerHeading}
              </div>
            )}
            <div className="egg-sale-story-body">
              {(headerStyle !== 'hero' || !sale.imageUrl) && sellerHeading}
              <p className="egg-sale-description">{sale.description}</p>
              {(isVerified || reviewCount > 0) && (
                <div className="egg-sale-trust">
                  {isVerified && <span><ShieldCheck size={15} aria-hidden="true" /> Verifierad säljare</span>}
                  {reviewCount > 0 && <a href="#egg-reviews"><Star size={15} aria-hidden="true" /> {avgRating.toLocaleString('sv-SE', { maximumFractionDigits: 1 })} · {reviewCount} {reviewCount === 1 ? 'recension' : 'recensioner'}</a>}
                </div>
              )}
              <div className="egg-sale-price-strip">
                <div><strong>{asKr(priceNumber)}</strong><span>{sale.size} ägg per karta</span></div>
                <p className="egg-sale-stock" data-empty={isSoldOut}><span aria-hidden="true" />{isSoldOut ? 'Slutsålt just nu' : `${remaining} ${remaining === 1 ? 'karta' : 'kartor'} kvar`}</p>
              </div>
              <div className="egg-sale-pickup">
                <MapPin size={19} aria-hidden="true" />
                <div>
                  <h2>{reko ? `Hämtning via ${reko.group}` : 'Hämtning'}</h2>
                  <p>{pickupLocation}</p>
                  {reko?.nextAt && <p className="egg-sale-pickup-time">{rekoDateLabel} kl {rekoTimeLabel}</p>}
                  <p className="egg-sale-secondary">{sale.pickup}</p>
                  {mapsDirectionsUrl && <a href={mapsDirectionsUrl} target="_blank" rel="noopener noreferrer" className="egg-sale-inline-link"><Navigation size={14} aria-hidden="true" /> Vägbeskrivning</a>}
                </div>
              </div>
              {listing?.id && !bookingConfirm && <a className="egg-sale-jump" href="#egg-booking">{isSoldOut ? 'Anmäl intresse' : 'Boka ägg'}<ArrowDown size={16} aria-hidden="true" /></a>}
              {socialProof && socialProof.last_booked_at && <p className="egg-sale-activity">Senast bokad {formatRelativeSv(socialProof.last_booked_at)}{socialProof.bookings_today > 0 ? ` · ${socialProof.bookings_today} ${socialProof.bookings_today === 1 ? 'bokning' : 'bokningar'} i dag` : ''}</p>}
            </div>
          </section>

          <section id="egg-booking" className="egg-sale-order" aria-labelledby="egg-booking-title">
            {bookingConfirm && receipt ? (
              <div className="egg-sale-receipt" role="status" tabIndex={-1} ref={receiptRef}>
                <CheckCircle2 size={28} aria-hidden="true" />
                <h2 id="egg-booking-title">Bokningsförfrågan skickad</h2>
                <p>Säljaren bekräftar tillgång och hämtning.</p>
                <dl className="egg-sale-receipt-lines">
                  <div><dt>Antal</dt><dd>{receipt.packs} {receipt.packs === 1 ? 'karta' : 'kartor'} · {receipt.packs * receipt.eggs_per_pack} ägg</dd></div>
                  <div><dt>Pris vid bokningen</dt><dd>{asKr(receipt.total_price_sek)}</dd></div>
                  <div><dt>Hämtas</dt><dd>{pickupLocation}</dd></div>
                  {receipt.pickup_label && <div><dt>Hämtning</dt><dd>{receipt.pickup_label}</dd></div>}
                  {receipt.reference && <div><dt>Bokningsnummer</dt><dd>{receipt.reference}</dd></div>}
                </dl>
                <p className="egg-sale-secondary">Ingen betalning har skett här.</p>
                {receipt.token && <Link className="egg-sale-portal-link" to={`/bestallning/${receipt.token}`}>Öppna min beställning <ArrowRight size={16} aria-hidden="true" /></Link>}
                {paymentDetails}
                <button type="button" className="egg-sale-text-button" onClick={() => { setBookingConfirm(false); setSwishConfirm(false); setReceipt(null); }}>Boka fler ägg</button>
              </div>
            ) : listing?.id ? isSoldOut ? (
              <>
                <BellRing className="egg-sale-order-icon" size={24} aria-hidden="true" />
                <h2 id="egg-booking-title">När det finns ägg igen</h2>
                {waitlistSubmitted ? <div role="status" className="egg-sale-success"><Check size={19} aria-hidden="true" /><div><strong>Du står på väntelistan</strong><p>Säljaren kan kontakta dig när fler ägg finns.</p></div></div> : (
                  <form onSubmit={event => submit('waitlist', event)} className="egg-sale-form">
                    <p className="egg-sale-secondary">Lämna e-post eller telefon så säljaren kan nå dig.</p>
                    <fieldset disabled={waitlistMutation.isPending}>
                      <div className="egg-sale-field"><label htmlFor="waitlist-name">Namn</label><Input id="waitlist-name" autoComplete="name" required maxLength={120} value={wlName} onChange={event => setWlName(event.target.value)} /></div>
                      <div className="egg-sale-field"><label htmlFor="waitlist-email">E-post</label><Input id="waitlist-email" autoComplete="email" type="email" maxLength={254} value={wlEmail} onChange={event => setWlEmail(event.target.value)} /></div>
                      <div className="egg-sale-form-row">
                        <div className="egg-sale-field"><label htmlFor="waitlist-phone">Telefon</label><Input id="waitlist-phone" autoComplete="tel" type="tel" maxLength={40} value={wlPhone} onChange={event => setWlPhone(event.target.value)} /></div>
                        <div className="egg-sale-field"><label htmlFor="waitlist-packs">Önskat antal kartor</label><Input id="waitlist-packs" type="number" min="1" max="1000" step="1" required value={wlPacks} onChange={event => setWlPacks(event.target.value)} /></div>
                      </div>
                      {waitlistMutation.isError && <p className="egg-sale-error" role="alert">{errorText(waitlistMutation.error)}</p>}
                      <Button type="submit" className="egg-sale-primary egg-sale-submit" disabled={waitlistMutation.isPending}>{waitlistMutation.isPending ? 'Skickar…' : 'Anmäl intresse'}</Button>
                    </fieldset>
                  </form>
                )}
              </>
            ) : (
              <>
                <p className="egg-sale-eyebrow">{sale.size}-pack</p>
                <h2 id="egg-booking-title">Boka ägg</h2>
                <form onSubmit={event => submit('booking', event)} className="egg-sale-form">
                  <fieldset disabled={bookingMutation.isPending}>
                    <div className="egg-sale-quantity-row">
                      <div className="egg-sale-field">
                        <label htmlFor="booking-packs">Antal kartor</label>
                        <div className="egg-sale-stepper">
                          <button type="button" aria-label="Minska antal kartor" disabled={packCount <= 1} onClick={() => setPacks(String(Math.max(1, packCount - 1)))}><Minus size={16} aria-hidden="true" /></button>
                          <Input id="booking-packs" type="number" inputMode="numeric" min="1" max={Math.min(remaining, 1000)} step="1" required value={packs} onChange={event => setPacks(event.target.value)} />
                          <button type="button" aria-label="Öka antal kartor" disabled={packCount >= Math.min(remaining, 1000)} onClick={() => setPacks(String(Math.min(remaining, 1000, packCount + 1)))}><Plus size={16} aria-hidden="true" /></button>
                        </div>
                      </div>
                      <div className="egg-sale-total" aria-live="polite"><span>{packCount > 0 ? `${packCount * Number(sale.size)} ägg` : 'Summa'}</span><strong>{packCount > 0 ? asKr(orderTotal) : '—'}</strong></div>
                    </div>
                    {tierRows.length > 0 && <details className="egg-sale-disclosure egg-sale-tiers"><summary>Mängdpriser · {asKr(pricePerPack)} per karta</summary><dl className="egg-sale-receipt-lines">{tierRows.map(row => <div key={row.label}><dt>{row.label}</dt><dd>{row.price}</dd></div>)}</dl></details>}
                    <div className="egg-sale-form-row">
                      <div className="egg-sale-field"><label htmlFor="booking-name">Ditt namn</label><Input id="booking-name" autoComplete="name" required maxLength={120} value={name} onChange={event => setName(event.target.value)} /></div>
                      <div className="egg-sale-field"><label htmlFor="booking-phone">Telefonnummer</label><Input id="booking-phone" autoComplete="tel" type="tel" required minLength={3} maxLength={40} value={phone} onChange={event => setPhone(event.target.value)} /></div>
                    </div>
                    <div className="egg-sale-field"><label htmlFor="booking-email">E-post för bekräftelse</label><Input id="booking-email" autoComplete="email" type="email" required maxLength={254} value={email} onChange={event => setEmail(event.target.value)} /></div>
                    {slots.length > 0 && <div className="egg-sale-field"><label htmlFor="booking-slot">Hämtningstid</label><select id="booking-slot" required value={pickupSlotId} onChange={event => setPickupSlotId(event.target.value)}><option value="">Välj tid</option>{slots.map(slot => { const full = slot.current_bookings >= slot.max_bookings; return <option key={slot.id} value={slot.id} disabled={full}>{slotLabel(slot)}{full ? ' · Fullt' : ''}</option>; })}</select></div>}
                    <details className="egg-sale-disclosure egg-sale-options">
                      <summary>Hämtare och meddelande <span>(valfritt)</span></summary>
                      <div className="egg-sale-disclosure-body">
                        <label className="egg-sale-checkbox"><input type="checkbox" checked={otherPickup} onChange={event => setOtherPickup(event.target.checked)} /> Någon annan hämtar åt mig</label>
                        {otherPickup && <div className="egg-sale-form-row"><div className="egg-sale-field"><label htmlFor="pickup-name">Hämtarens namn</label><Input id="pickup-name" required maxLength={120} value={pickupPersonName} onChange={event => setPickupPersonName(event.target.value)} /></div><div className="egg-sale-field"><label htmlFor="pickup-phone">Hämtarens telefon <span>(valfritt)</span></label><Input id="pickup-phone" type="tel" maxLength={40} value={pickupPersonPhone} onChange={event => setPickupPersonPhone(event.target.value)} /></div></div>}
                        <div className="egg-sale-field"><label htmlFor="booking-message">Meddelande till säljaren</label><Textarea id="booking-message" maxLength={2000} value={message} onChange={event => setMessage(event.target.value)} placeholder="Till exempel önskad hämtningstid" /></div>
                      </div>
                    </details>
                    {bookingMutation.isError && <p className="egg-sale-error" role="alert">{errorText(bookingMutation.error)}</p>}
                    <Button type="submit" className="egg-sale-primary egg-sale-submit" disabled={bookingMutation.isPending}>{bookingMutation.isPending ? <><Loader2 className="animate-spin" size={17} aria-hidden="true" /> Skickar bokning…</> : <>Skicka bokningsförfrågan <ArrowRight size={17} aria-hidden="true" /></>}</Button>
                    <p className="egg-sale-form-note">Säljaren bekräftar din bokning. Du betalar efter överenskommelse.</p>
                  </fieldset>
                </form>
              </>
            ) : (
              <>
                <h2 id="egg-booking-title">Kontakta säljaren</h2>
                <p className="egg-sale-secondary">{sale.contact}</p>
                <p>Stäm av antal kartor och hämtning med säljaren.</p>
                {paymentDetails}
              </>
            )}
          </section>
        </div>

        <div className="egg-sale-more">
          <section className="egg-sale-details" aria-labelledby="egg-details-title">
            <h2 id="egg-details-title">Kontakt och hämtning</h2>
            <div className="egg-sale-details-row"><h3>Kontakt</h3><p className="egg-sale-preserve">{sale.contact}</p></div>
            {sizeRows.length > 0 && <div className="egg-sale-details-row"><h3>Fler förpackningar</h3><div><dl className="egg-sale-receipt-lines">{sizeRows.map(row => <div key={row.label}><dt>{row.label}</dt><dd>{row.price}</dd></div>)}</dl><p className="egg-sale-secondary">Fråga säljaren om tillgång och bokning.</p></div></div>}
            {listing?.latitude != null && listing?.longitude != null && <details className="egg-sale-disclosure"><summary><MapPin size={16} aria-hidden="true" /> Visa karta till hämtning</summary><div className="egg-sale-map"><ExternalEmbedGate service="OpenStreetMap"><iframe title="Karta till hämtning" src={`https://www.openstreetmap.org/export/embed.html?bbox=${Number(listing.longitude)-0.01}%2C${Number(listing.latitude)-0.01}%2C${Number(listing.longitude)+0.01}%2C${Number(listing.latitude)+0.01}&layer=mapnik&marker=${Number(listing.latitude)}%2C${Number(listing.longitude)}`} loading="lazy" referrerPolicy="no-referrer" /></ExternalEmbedGate></div></details>}
            {!bookingConfirm && listing?.id && paymentDetails}
            <div className="egg-sale-share-links"><button type="button" className="egg-sale-text-button" onClick={() => copy(shareText)}><Copy size={15} aria-hidden="true" /> Kopiera säljinformation</button><Link to="/karta">Fler säljare på kartan <ArrowRight size={15} aria-hidden="true" /></Link></div>
          </section>

          {listingIsPublic && listing?.id && !isSoldOut && <section className="egg-sale-subscription" aria-labelledby="egg-subscription-title">
            <Repeat size={21} aria-hidden="true" />
            <h2 id="egg-subscription-title">Ägg lite oftare?</h2>
            {subscriptionSubmitted ? <div role="status" className="egg-sale-success"><Check size={18} aria-hidden="true" /><div><strong>Önskemålet är sparat</strong><p>Säljaren bekräftar upplägg och hämtning. Inga återkommande bokningar är startade.</p></div></div> : <>
              <p className="egg-sale-secondary">Berätta hur ofta du vill köpa, så kan säljaren stämma av ett upplägg med dig.</p>
              {!showSub ? <button type="button" className="egg-sale-inline-link" onClick={() => setShowSub(true)}>Fråga om regelbundna köp <ArrowRight size={16} aria-hidden="true" /></button> : (
                <form className="egg-sale-form" onSubmit={event => submit('subscription', event)}>
                  <fieldset disabled={subscriptionMutation.isPending}>
                    <div className="egg-sale-form-row">
                      <div className="egg-sale-field"><label htmlFor="subscription-frequency">Hur ofta?</label><select id="subscription-frequency" value={subFreq} onChange={event => setSubFreq(event.target.value as typeof subFreq)}><option value="weekly">Varje vecka</option><option value="biweekly">Varannan vecka</option><option value="monthly">Varje månad</option></select></div>
                      <div className="egg-sale-field"><label htmlFor="subscription-packs">Kartor per gång</label><Input id="subscription-packs" type="number" min="1" max="1000" step="1" required value={subPacks} onChange={event => setSubPacks(event.target.value)} /></div>
                    </div>
                    <div className="egg-sale-field"><label htmlFor="subscription-name">Namn</label><Input id="subscription-name" autoComplete="name" required maxLength={120} value={subName} onChange={event => setSubName(event.target.value)} /></div>
                    <div className="egg-sale-field"><label htmlFor="subscription-email">E-post</label><Input id="subscription-email" autoComplete="email" type="email" required maxLength={254} value={subEmail} onChange={event => setSubEmail(event.target.value)} /></div>
                    <div className="egg-sale-field"><label htmlFor="subscription-phone">Telefon <span>(valfritt)</span></label><Input id="subscription-phone" autoComplete="tel" type="tel" maxLength={40} value={subPhone} onChange={event => setSubPhone(event.target.value)} /></div>
                    {subscriptionMutation.isError && <p className="egg-sale-error" role="alert">{errorText(subscriptionMutation.error)}</p>}
                    <Button type="submit" className="egg-sale-primary egg-sale-submit" disabled={subscriptionMutation.isPending}>{subscriptionMutation.isPending ? 'Skickar…' : 'Skicka önskemål'}</Button>
                    <button type="button" className="egg-sale-text-button" onClick={() => setShowSub(false)}>Avbryt</button>
                  </fieldset>
                </form>
              )}
            </>}
          </section>}
        </div>

        {sections.length > 0 && <div className="egg-sale-custom"><CustomSectionsRenderer sections={sections} accent={sectionAccent} /></div>}
        {reviewCount > 0 && <section id="egg-reviews" className="egg-sale-reviews" aria-labelledby="egg-reviews-title"><header><h2 id="egg-reviews-title">Från köparna</h2><p><Star size={16} aria-hidden="true" /> {avgRating.toLocaleString('sv-SE', { maximumFractionDigits: 1 })} av 5 · {reviewCount} {reviewCount === 1 ? 'recension' : 'recensioner'}</p></header><div className="egg-sale-review-grid">{(publicReviews as any[]).slice(0, 5).map(review => <figure key={review.id}><figcaption>{review.customer_name}<span aria-label={`${Number(review.rating)} av 5 stjärnor`}>{[1,2,3,4,5].map(n => <Star key={n} size={13} aria-hidden="true" fill={n <= Number(review.rating) ? 'currentColor' : 'none'} />)}</span></figcaption>{review.comment && <blockquote>{review.comment}</blockquote>}</figure>)}</div></section>}
        <div className="egg-sale-alert"><EggAlertSignup source="public-egg-sale" utmCampaign={sale.location ? `egg-alert-sale-${sale.location.toLowerCase().replace(/\s+/g,'-')}` : 'egg-alert-sale'} ortName={sale.location || null} /></div>
        <footer className="egg-sale-footer"><Link to="/salja-agg">Agdas äggbod <span>av Hönsgården</span></Link><Link to="/login?mode=register">Skapa en egen säljsida <ArrowRight size={15} aria-hidden="true" /></Link></footer>
      </div>
    </main>
  );
}
