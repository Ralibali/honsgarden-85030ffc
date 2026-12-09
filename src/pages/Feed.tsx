import React, { useMemo, useState } from 'react';
import { todayLocal } from '@/lib/datetime';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Plus, Package, Egg, Calculator, Loader2, Trash2, Wheat, CalendarDays } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { toast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { PremiumGate } from '@/components/PremiumGate';
import EmptyState from '@/components/EmptyState';
import QueryNotice from '@/components/QueryNotice';
import AffiliateProductStrip from '@/components/affiliate/AffiliateProductStrip';
import PageHeader from '@/components/PageHeader';
import { computeFeedForecast } from '@/lib/feedForecast';
import { useAuth } from '@/hooks/useAuth';
import { useFeedWeighing } from '@/hooks/useFeedWeighing';
import FeedTools from '@/components/farm/FeedTools';
import { shortSvDate } from '@/lib/farmPulse';

const FEED_CATEGORIES: { value: string; label: string }[] = [
  { value: 'layer', label: 'Värphönsfoder' },
  { value: 'starter', label: 'Kycklingfoder (starter)' },
  { value: 'grower', label: 'Tillväxtfoder (grower)' },
  { value: 'grain', label: 'Spannmål / korn' },
  { value: 'scratch', label: 'Pickfoder / scratch' },
  { value: 'oyster_shell', label: 'Ostronskal / kalcium' },
  { value: 'grit', label: 'Grit' },
  { value: 'treats', label: 'Godis / mjölmask' },
  { value: 'other', label: 'Annat' },
];

function formatKr(value: number) {
  return `${Number(value || 0).toLocaleString('sv-SE', { maximumFractionDigits: 1 })} kr`;
}

export default function Feed() {
  const queryClient = useQueryClient();
  const [visible, setVisible] = useState(25);
  const [open, setOpen] = useState(false);
  const [newType, setNewType] = useState('');
  const [newCost, setNewCost] = useState('');
  const [newKg, setNewKg] = useState('');
  const [newBrand, setNewBrand] = useState('');
  const [newCategory, setNewCategory] = useState<string>('');
  const [newDate, setNewDate] = useState<string>(() => todayLocal());

  const { data: feedRecords = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['feed'],
    queryFn: () => api.getFeedRecords(),
  });

  const { data: eggs = [], isLoading: eggsLoading, isError: eggsError, refetch: reloadEggs } = useQuery({
    queryKey: ['eggs'],
    queryFn: () => api.getEggs(),
    staleTime: 60_000,
  });

  const { user } = useAuth();
  const weighing = useFeedWeighing(user?.id);
  const today = todayLocal();
  const forecast = useMemo(() => computeFeedForecast(feedRecords, eggs, today, weighing.data), [feedRecords, eggs, today, weighing.data]);

  const invalidateFeed = () => {
    for (const key of ['feed', 'feed-records', 'feed-stats', 'feed-inventory']) {
      void queryClient.invalidateQueries({ queryKey: [key] });
    }
  };

  const createMutation = useMutation({
    mutationFn: (data: any) => api.createFeedRecord(data),
    onSuccess: () => {
      invalidateFeed();
      toast({ title: 'Foderinköpet är sparat 🌾' });
      setOpen(false);
      setNewType('');
      setNewCost('');
      setNewKg('');
      setNewBrand('');
      setNewCategory('');
      setNewDate(todayLocal());
    },
    onError: () => toast({
      title: 'Något gick fel',
      description: 'Vi kunde inte spara foderinköpet just nu. Kontrollera anslutningen och försök igen.',
      variant: 'destructive',
    }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.deleteFeedRecord(id),
    onSuccess: () => {
      invalidateFeed();
      toast({ title: 'Foderinköpet är borttaget' });
    },
    onError: () => toast({ title: 'Kunde inte ta bort foderinköpet', description: 'Kontrollera anslutningen och försök igen.', variant: 'destructive' }),
  });

  const handleAdd = (event: React.FormEvent) => {
    event.preventDefault();
    if (createMutation.isPending || !newType.trim() || !newCost || !Number.isFinite(Number(newCost)) || Number(newCost) < 0 || !Number.isFinite(Number(newKg)) || Number(newKg) < 0) return;
    createMutation.mutate({
      feed_type: newType.trim(),
      cost: Number(newCost),
      amount_kg: Number(newKg) || 0,
      date: newDate && newDate <= todayLocal() ? newDate : todayLocal(),
      brand: newBrand || null,
      feed_category: newCategory || null,
    } as any);
  };

  const totalCost = feedRecords.reduce((sum, record) => sum + (Number(record.cost) || 0), 0);
  const totalKg = feedRecords.reduce((sum, record) => sum + (Number(record.amount_kg) || 0), 0);
  const costPerEgg = forecast.costPerEgg ?? 0;
  const hasRunway = forecast.confidence !== 'none' && !forecast.stale && forecast.daysLeft !== null;

  if (isError || eggsError || weighing.isError) return <QueryNotice title="Kunde inte läsa foderöversikten" onRetry={() => { void refetch(); void reloadEggs(); void weighing.refetch(); }} />;

  if (isLoading || eggsLoading || weighing.isLoading) {
    return (
      <div className="max-w-5xl mx-auto space-y-4 animate-fade-in">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-44 rounded-3xl" />
        <Skeleton className="h-32 rounded-3xl" />
      </div>
    );
  }

  return (
    <PremiumGate feature="Foderspårning" featureKey="feed" blur>
      <div className="feed-journal max-w-5xl mx-auto space-y-4 sm:space-y-6 animate-fade-in">
        <PageHeader
          title="Foder"
          emoji="🌾"
          subtitle="Vad går åt – och vad kostar äggen egentligen?"
          actions={(
            <Button className="gap-2 rounded-xl" onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" />
              Lägg in inköp
            </Button>
          )}
        />

        {user && <FeedTools userId={user.id} last={weighing.data}/>}
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="rounded-3xl sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-serif text-xl">Vad köpte du till flocken?</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleAdd} className="space-y-4 pt-2" aria-busy={createMutation.isPending}>
              <div>
                <label htmlFor="feed-description" className="data-label mb-1.5 block">Beskrivning</label>
                <Input
                  id="feed-description"
                  className="rounded-xl h-11"
                  placeholder="T.ex. Hönsfoder 25 kg"
                  value={newType}
                  onChange={(event) => setNewType(event.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="feed-brand" className="data-label mb-1.5 block">Märke <span className="normal-case font-normal">(valfritt)</span></label>
                  <Input id="feed-brand" className="rounded-xl h-11" placeholder="T.ex. Granngården" value={newBrand} onChange={(event) => setNewBrand(event.target.value)} />
                </div>
                <div>
                  <label htmlFor="feed-category" className="data-label mb-1.5 block">Typ <span className="normal-case font-normal">(valfritt)</span></label>
                  <Select value={newCategory} onValueChange={setNewCategory}>
                    <SelectTrigger id="feed-category" className="rounded-xl h-11"><SelectValue placeholder="Välj fodertyp" /></SelectTrigger>
                    <SelectContent>
                      {FEED_CATEGORIES.map((category) => (
                        <SelectItem key={category.value} value={category.value}>{category.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <label className="data-label mb-1.5 block" htmlFor="feed-date">Inköpsdatum</label>
                <Input id="feed-date" className="rounded-xl h-11" type="date" max={todayLocal()} value={newDate} onChange={(event) => setNewDate(event.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="feed-cost" className="data-label mb-1.5 block">Pris (kr)</label>
                  <Input id="feed-cost" className="rounded-xl h-11" placeholder="kr" type="number" inputMode="decimal" min={0} step="any" required value={newCost} onChange={(event) => setNewCost(event.target.value)} />
                </div>
                <div>
                  <label htmlFor="feed-weight" className="data-label mb-1.5 block">Vikt (kg, valfritt)</label>
                  <Input id="feed-weight" className="rounded-xl h-11" placeholder="kg" type="number" inputMode="decimal" min={0} step="any" value={newKg} onChange={(event) => setNewKg(event.target.value)} />
                </div>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Det räcker med beskrivning och pris. Med vikten kan Hönsgården räkna ut hur länge fodret räcker – lägg gärna in äldre inköp med rätt datum.
              </p>
              {createMutation.isError && <p role="alert" className="text-sm text-destructive">Foderinköpet kunde inte sparas. Kontrollera anslutningen och försök igen.</p>}
              <Button type="submit" className="w-full h-11 rounded-xl" disabled={createMutation.isPending || !newType.trim() || !newCost}>
                {createMutation.isPending && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
                Spara i foderjournalen
              </Button>
            </form>
          </DialogContent>
        </Dialog>

        {feedRecords.length === 0 ? (
          <EmptyState
            icon={Wheat}
            title="Foderjournalen är redo"
            description="Lägg in nästa säck eller påse du köper. Därifrån kan Hönsgården börja räkna på förbrukning och ungefär vad fodret kostar per ägg."
            actionLabel="Lägg in första inköpet"
            onAction={() => setOpen(true)}
            secondaryLabel="Logga dagens ägg"
            onSecondaryAction={() => window.location.assign('/app/eggs')}
          />
        ) : (
          <>
            <Card className="feed-journal__story overflow-hidden">
              <CardContent className="p-5 sm:p-7">
                <div className="flex items-start gap-4">
                  <div className="feed-journal__story-icon"><Wheat className="h-5 w-5" /></div>
                  <div className="min-w-0 flex-1">
                    <p className="data-label">Så ser fodret ut just nu</p>
                    <h2 className="font-serif text-xl sm:text-2xl text-foreground mt-1 leading-tight">
                      {costPerEgg > 0
                        ? `Ungefär ${formatKr(costPerEgg)} i foder per ägg`
                        : `${formatKr(totalCost)} loggat i foder hittills`}
                    </h2>
                    <p className="text-sm text-muted-foreground leading-relaxed mt-2">
                      {costPerEgg > 0
                        ? `Räknat på ${forecast.costPeriodEggs.toLocaleString('sv-SE')} ägg och ${formatKr(forecast.costPeriodSek)} i foder ${forecast.costBasis === 'between_purchases' ? 'mellan första och senaste inköpet' : 'sedan första inköpet'}.`
                        : totalKg > 0 ? `Du har loggat ${totalKg.toLocaleString('sv-SE')} kg foder.` : 'Du har börjat bygga din foderhistorik.'}
                    </p>
                    <p className="text-sm text-foreground leading-relaxed mt-2" data-testid="feed-runway">
                      {hasRunway
                        ? forecast.daysLeft! > 0
                          ? `Med er takt, ca ${forecast.kgPerDay!.toLocaleString('sv-SE', { maximumFractionDigits: 2 })} kg om dygnet, räcker fodret ungefär ${forecast.daysLeft} dagar till – köp nytt omkring ${shortSvDate(forecast.runOutDate!)}.`
                          : `Med er takt kan fodret vara slut nu. Har du köpt nytt? Lägg in inköpet så räknar vi om.`
                        : forecast.lastPurchaseDate
                          ? 'Lägg in nästa inköp när det blir dags, så räknar Hönsgården ut hur länge en säck räcker hos er.'
                          : 'Ange vikt på inköpen så kan Hönsgården räkna ut hur länge fodret räcker.'}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="feed-journal__facts grid grid-cols-1 sm:grid-cols-3 gap-3">
              <FeedFact icon={Package} value={totalKg > 0 ? `${totalKg.toLocaleString('sv-SE')} kg` : '–'} label="foder loggat" text="Ger en bild av hur mycket som faktiskt går åt." />
              <FeedFact icon={Calculator} value={formatKr(totalCost)} label="lagt på foder" text="Summan av inköpen du har sparat här." />
              <FeedFact icon={Egg} value={costPerEgg > 0 ? formatKr(costPerEgg) : '–'} label="per ägg" text={costPerEgg > 0 ? 'Fodret som gått åt delat med äggen under samma period.' : 'Visas när minst 20 ägg är loggade sedan första inköpet.'} />
            </div>

            <Card className="feed-journal__history overflow-hidden">
              <CardHeader className="px-4 sm:px-6 pb-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <CardTitle className="font-serif text-lg">Foderjournal</CardTitle>
                    <p className="text-xs text-muted-foreground mt-1">Dina inköp, nyast först.</p>
                  </div>
                  <span className="feed-journal__count">{feedRecords.length} {feedRecords.length === 1 ? 'inköp' : 'inköp'}</span>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <div className="divide-y divide-border/60">
                  {feedRecords.slice(0, visible).map((record: any) => {
                    const id = record._id || record.id;
                    const kg = Number(record.amount_kg || record.kg || 0);
                    return (
                      <div key={id} className="feed-journal__row px-4 sm:px-6 py-3.5">
                        <div className="feed-journal__date-mark"><CalendarDays className="h-3.5 w-3.5" /></div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-foreground truncate">{record.feed_type || record.type}</p>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {record.date}{kg > 0 ? ` · ${kg.toLocaleString('sv-SE')} kg` : ''}{record.brand ? ` · ${record.brand}` : ''}
                          </p>
                        </div>
                        <span className="font-semibold text-sm text-foreground tabular-nums shrink-0">{formatKr(Number(record.cost || 0))}</span>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 text-muted-foreground/60 hover:text-destructive shrink-0"
                          onClick={() => deleteMutation.mutate(id)}
                          aria-label="Ta bort foderinköp"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              {feedRecords.length > visible && <Button variant="outline" className="m-4" onClick={() => setVisible(n => n + 25)}>Visa fler inköp ({feedRecords.length - visible} kvar)</Button>}
              </CardContent>
            </Card>
          </>
        )}

        <AffiliateProductStrip category="foder" title="Foder & tillbehör" />
      </div>
    </PremiumGate>
  );
}

function FeedFact({ icon: Icon, value, label, text }: { icon: React.ElementType; value: string; label: string; text: string }) {
  return (
    <div className="feed-journal__fact">
      <span className="feed-journal__fact-icon"><Icon className="h-4 w-4" /></span>
      <strong>{value}</strong>
      <span>{label}</span>
      <p>{text}</p>
    </div>
  );
}
