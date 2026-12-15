import { useRef, useState } from 'react';
import type { SellerListing } from '@/lib/eggSalesSeller';
import { normalizeTiers } from '@/lib/eggSalePricing';
import { useQueryClient } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { Loader2, Plus, ImagePlus, X } from 'lucide-react';
import LegalReadinessChecklist from '@/components/LegalReadinessChecklist';
import EggFeedPriceSupport from '@/components/egg-sales/EggFeedPriceSupport';

function slugify(input: string) {
  const base = input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/å|ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || 'agg'}-${suffix}`;
}

type Props = {
  trigger?: React.ReactNode;
  listing?: SellerListing;
  onCreated?: (listing: { id: string; slug: string }) => void;
};

export default function CreateEggSaleListingDialog({ trigger, listing, onCreated }: Props) {
  const queryClient = useQueryClient();
  const hasPriceTiers = normalizeTiers(listing?.price_tiers).length > 0;
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const submitLock = useRef(false);
  const editingSnapshot = useRef<SellerListing | null>(null);
  const uploadLock = useRef(false);
  const [uploading, setUploading] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [pricePerPack, setPricePerPack] = useState<string>('60');
  const [eggsPerPack, setEggsPerPack] = useState<string>('12');
  const [stockPacks, setStockPacks] = useState<string>('5');
  const [pickupInfo, setPickupInfo] = useState('');
  const [swishNumber, setSwishNumber] = useState('');
  const [swishName, setSwishName] = useState('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [rekoEnabled, setRekoEnabled] = useState(false);
  const [rekoGroup, setRekoGroup] = useState('');
  const [rekoLocation, setRekoLocation] = useState('');
  const [rekoDate, setRekoDate] = useState('');
  const [rekoRecurring, setRekoRecurring] = useState(true);

  const reset = () => {
    setTitle(''); setDescription(''); setLocation('');
    setPricePerPack('60'); setEggsPerPack('12'); setStockPacks('5');
    setPickupInfo(''); setSwishNumber(''); setSwishName('');
    setImageUrl(null);
    setRekoEnabled(false); setRekoGroup(''); setRekoLocation(''); setRekoDate(''); setRekoRecurring(true);
  };

  const handleOpen = (next: boolean) => {
    if (saving || uploading) return;
    if (next && listing) {
      editingSnapshot.current = listing;
      setTitle(listing.title || ''); setDescription(listing.description || ''); setLocation(listing.location || '');
      setPricePerPack(String(listing.price_per_pack)); setEggsPerPack(String(listing.eggs_per_pack)); setStockPacks(String(listing.packs_available));
      setPickupInfo(listing.pickup_info || ''); setSwishNumber(listing.swish_number || ''); setSwishName(listing.swish_name || '');
      setImageUrl(listing.image_url); setRekoEnabled(listing.reko_enabled); setRekoGroup(listing.reko_group_name || '');
      setRekoLocation(listing.reko_pickup_location || ''); setRekoRecurring(listing.reko_recurring_biweekly);
      if (listing.reko_next_pickup_at) {
        const local = new Date(listing.reko_next_pickup_at);
        local.setMinutes(local.getMinutes() - local.getTimezoneOffset());
        setRekoDate(Number.isFinite(local.getTime()) ? local.toISOString().slice(0, 16) : '');
      } else setRekoDate('');
    }
    setOpen(next);
  };

  const onImageChange = async (file: File | null) => {
    if (!file || uploadLock.current) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.type)) {
      toast({ title: 'Välj en JPG-, PNG-, WebP- eller AVIF-bild', variant: 'destructive' });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast({ title: 'Bilden är för stor', description: 'Max 5 MB.', variant: 'destructive' });
      return;
    }
    uploadLock.current = true;
    setUploading(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id;
      if (!uid) throw new Error('Du måste vara inloggad.');
      const ext = file.name.split('.').pop() || 'jpg';
      const path = `${uid}/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from('egg-sale-images').upload(path, file, {
        upsert: false, contentType: file.type,
      });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from('egg-sale-images').getPublicUrl(path);
      setImageUrl(pub.publicUrl);
    } catch (err: any) {
      toast({ title: 'Kunde inte ladda upp bilden', description: err?.message || String(err), variant: 'destructive' });
    } finally {
      uploadLock.current = false;
      setUploading(false);
    }
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLock.current || uploadLock.current) return;
    if (!title.trim()) {
      toast({ title: 'Titel saknas', description: 'Skriv en kort rubrik för säljsidan.', variant: 'destructive' });
      return;
    }
    const price = Number(pricePerPack);
    const stock = Number(stockPacks);
    const eggs = Number(eggsPerPack);
    if (!Number.isFinite(price) || price <= 0 || price > 100000) {
      toast({ title: 'Felaktigt pris', variant: 'destructive' }); return;
    }
    if (!Number.isInteger(stock) || stock < 0 || stock > 100000) {
      toast({ title: 'Felaktigt lagerantal', variant: 'destructive' }); return;
    }
    if (!Number.isInteger(eggs) || eggs < 1 || eggs > 1000) {
      toast({ title: 'Ange ett helt antal ägg mellan 1 och 1 000', variant: 'destructive' }); return;
    }
    if (rekoEnabled && rekoDate && !Number.isFinite(new Date(rekoDate).getTime())) {
      toast({ title: 'Välj en giltig tid för utlämning', variant: 'destructive' }); return;
    }
    submitLock.current = true;
    setSaving(true);
    try {
      const { data: userData, error: userErr } = await supabase.auth.getUser();
      if (userErr || !userData.user) throw new Error('Du måste vara inloggad.');
      if (listing && listing.user_id !== userData.user.id) throw new Error('Säljsidan tillhör ett annat konto.');
      const payload = {
        user_id: userData.user.id,
        slug: listing?.slug || slugify(title),
        title: title.trim(),
        description: description.trim() || 'Färska ägg från lokal hönsgård.',
        location: location.trim() || null,
        price_per_pack: price,
        eggs_per_pack: eggs,
        packs_available: stock,
        ...(listing && stock === listing.packs_available ? {} : { stock_packs: stock, stock_source: 'manual' }),
        pickup_info: pickupInfo.trim() || null,
        swish_number: swishNumber.trim() || null,
        swish_name: swishName.trim() || null,
        image_url: imageUrl,
        is_active: listing?.is_active ?? true,
        auto_publish: listing?.auto_publish ?? true,
        reko_enabled: rekoEnabled,
        reko_group_name: rekoEnabled ? (rekoGroup.trim() || null) : null,
        reko_pickup_location: rekoEnabled ? (rekoLocation.trim() || null) : null,
        reko_next_pickup_at: rekoEnabled && rekoDate ? new Date(rekoDate).toISOString() : null,
        reko_recurring_biweekly: rekoEnabled ? rekoRecurring : false,
      };
      const table = supabase.from('public_egg_sale_listings');
      const query = listing ? table.update(payload).eq('id', listing.id).eq('user_id', userData.user.id).eq('updated_at', editingSnapshot.current?.updated_at || listing.updated_at) : table.insert(payload);
      const { data, error } = await query.select('id, slug').single();
      if (error?.code === 'PGRST116' && listing) {
        await queryClient.invalidateQueries({ queryKey: ['agda-pro-listings'] });
        throw new Error('Säljsidan har ändrats. Stäng och öppna redigeringen igen för att hämta de senaste uppgifterna.');
      }
      if (error) throw error;
      toast({
        title: listing ? 'Säljsidan är uppdaterad' : 'Säljsidan är skapad',
        description: `Din länk: honsgarden.se/s/${data.slug}`,
      });
      queryClient.invalidateQueries({ queryKey: ['egg-sales-browser-listings'] });
      queryClient.invalidateQueries({ queryKey: ['agda-pro-listings'] });
      queryClient.invalidateQueries({ queryKey: ['egg-sales-overview-listings'] });
      queryClient.invalidateQueries({ queryKey: ['agda-customize-listings'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-listings'] });
      queryClient.invalidateQueries({ queryKey: ['public-egg-sale-listing-v3', data.slug] });
      queryClient.invalidateQueries({ queryKey: ['public-basket-packs', data.id] });
      if (!listing) onCreated?.(data);
      reset();
      setOpen(false);
    } catch (err: any) {
      toast({
        title: listing ? 'Kunde inte uppdatera säljsidan' : 'Det gick inte att skapa säljsidan',
        description: err?.message || err?.error_description || 'Försök igen om en stund.',
        variant: 'destructive',
      });
    } finally {
      submitLock.current = false;
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button className="gap-2 rounded-xl">
            <Plus className="h-4 w-4" /> Skapa säljsida
          </Button>
        )}
      </DialogTrigger>
      <DialogContent onEscapeKeyDown={(event) => { if (saving || uploading) event.preventDefault(); }} className="max-w-lg max-h-[90dvh] overflow-y-auto data-[state=open]:animate-none data-[state=closed]:animate-none">
        <DialogHeader className="pr-8">
          <DialogTitle className="font-serif">{listing ? 'Redigera säljsida' : 'Skapa säljsida'}</DialogTitle>
          <DialogDescription>
            {listing ? 'Ändringarna visas på samma säljlänk när du sparar.' : 'Din bild, ditt pris och platsen för hämtning.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="title">Rubrik *</Label>
            <Input id="title" value={title} onChange={(e) => setTitle(e.target.value.slice(0, 80))} placeholder="t.ex. Färska ägg från Strömsnäs gård" required />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="description">Beskrivning</Label>
            <Textarea id="description" value={description} onChange={(e) => setDescription(e.target.value.slice(0, 500))} placeholder="Om äggen och din gård" rows={3} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="price">Pris per karta (kr) *</Label>
              <Input id="price" type="number" min={0.01} max={100000} step={0.01} value={pricePerPack} onChange={(e) => setPricePerPack(e.target.value)} aria-describedby={hasPriceTiers ? 'price-tiers-note' : undefined} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="eggs">Ägg per karta</Label>
              <Input id="eggs" type="number" min={1} max={1000} step={1} value={eggsPerPack} onChange={(e) => setEggsPerPack(e.target.value)} />
            </div>
          </div>

          {hasPriceTiers && <p id="price-tiers-note" className="text-sm text-muted-foreground">Säljsidan har prissteg som går före detta grundpris. Du ändrar dem under Bokningar → Priser.</p>}

          {open && <EggFeedPriceSupport price={pricePerPack} packSize={eggsPerPack} listingOwner={listing?.user_id} />}

          <div className="space-y-1.5">
            <Label htmlFor="stock">{listing ? 'Totalt publicerade kartor, inklusive bokade' : 'Antal kartor i lager *'}</Label>
            <Input id="stock" type="number" min={0} max={100000} step={1} value={stockPacks} onChange={(e) => setStockPacks(e.target.value)} required />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="location">Plats (visas för köpare)</Label>
            <Input id="location" value={location} onChange={(e) => setLocation(e.target.value.slice(0, 80))} placeholder="t.ex. Strömsnäs, Vimmerby" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pickup">Hämtinformation</Label>
            <Textarea id="pickup" value={pickupInfo} onChange={(e) => setPickupInfo(e.target.value.slice(0, 300))} placeholder="t.ex. Hämtas vid ladugården vardagar 16–19." rows={2} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="swish">Swish-nummer</Label>
              <Input id="swish" value={swishNumber} onChange={(e) => setSwishNumber(e.target.value.slice(0, 20))} placeholder="123 456 78 90" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="swish-name">Swish-mottagare</Label>
              <Input id="swish-name" value={swishName} onChange={(e) => setSwishName(e.target.value.slice(0, 40))} placeholder="t.ex. Emelie H." />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Bild (valfritt)</Label>
            {imageUrl ? (
              <div className="relative rounded-xl overflow-hidden border">
                <img src={imageUrl} alt="" className="w-full h-40 object-cover" />
                <button
                  type="button"
                  onClick={() => setImageUrl(null)}
                  className="absolute top-2 right-2 h-7 w-7 rounded-full bg-background/90 border flex items-center justify-center"
                  aria-label="Ta bort bild"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <label className="flex items-center justify-center gap-2 border border-dashed rounded-xl px-3 py-6 cursor-pointer hover:bg-muted/40 text-sm text-muted-foreground">
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                {uploading ? 'Laddar upp…' : 'Lägg till bild (max 5 MB)'}
                <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={uploading} className="sr-only" onChange={(e) => onImageChange(e.target.files?.[0] ?? null)} />
              </label>
            )}
          </div>

          <div className="rounded-xl border p-3 space-y-2 bg-muted/30">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                className="h-4 w-4 accent-primary"
                checked={rekoEnabled}
                onChange={(e) => setRekoEnabled(e.target.checked)}
              />
              <span className="text-sm font-medium">Erbjud REKO-utlämning</span>
            </label>
            {rekoEnabled && (
              <div className="space-y-2 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="reko-group" className="text-xs">REKO-grupp</Label>
                    <Input id="reko-group" value={rekoGroup} onChange={(e) => setRekoGroup(e.target.value.slice(0, 80))} placeholder="t.ex. REKO Linköping" />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="reko-loc" className="text-xs">Utlämningsort</Label>
                    <Input id="reko-loc" value={rekoLocation} onChange={(e) => setRekoLocation(e.target.value.slice(0, 80))} placeholder="t.ex. ICA-parkeringen" />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="reko-date" className="text-xs">Nästa utlämning</Label>
                  <Input id="reko-date" type="datetime-local" value={rekoDate} onChange={(e) => setRekoDate(e.target.value)} />
                </div>
                <label className="flex items-center gap-2 cursor-pointer text-xs text-muted-foreground">
                  <input type="checkbox" className="h-3.5 w-3.5 accent-primary" checked={rekoRecurring} onChange={(e) => setRekoRecurring(e.target.checked)} />
                  Upprepa varannan vecka
                </label>
              </div>
            )}
          </div>

          <LegalReadinessChecklist />



          <DialogFooter className="gap-2">
            <Button type="button" variant="ghost" onClick={() => handleOpen(false)} disabled={saving || uploading}>Avbryt</Button>
            <Button type="submit" disabled={saving || uploading} className="gap-2">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {saving ? 'Sparar…' : listing ? 'Spara ändringar' : 'Skapa säljsida'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
