import { getFarmUserIds } from '@/lib/farmScope';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import HatchingPage from './Hatching';
import PageHeader from '@/components/PageHeader';
import PairPreview from '@/components/breeding/PairPreview';
import BreedingInsights from '@/components/breeding/BreedingInsights';
import { hatchSpecies, isSpecies, speciesKeys } from '@/lib/hatchSpecies';
import { api } from '@/lib/api';
import { selectAll } from '@/lib/selectAll';
import { isIsoDay } from '@/lib/isoDay';
import { withRequestTimeout } from '@/lib/requestTimeout';
import QueryNotice from '@/components/QueryNotice';
import { getPairsForHatch, useBreedingStock } from '@/components/breeding/useBreedingData';
import { todayLocal } from '@/lib/datetime';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter,
} from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Heart, Plus, Egg, Trash2, Loader2, Baby, Calendar } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/EmptyState';
import { PremiumGate } from '@/components/PremiumGate';
import BreedingAnalysisCard from '@/components/BreedingAnalysisCard';

function PairsTab() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: '', rooster_id: '', hen_ids: [] as string[],
    start_date: todayLocal(),
    goal: '', notes: '',
  });

  const stock = useBreedingStock();
  const hens = stock.data ?? [];
  const pairList = useQuery({
    queryKey: ['breeding_pairs', 'list', user?.id],
    queryFn: () => withRequestTimeout(async signal => {
      const owners = await getFarmUserIds();
      const { data, error } = await selectAll(() => supabase.from('breeding_pairs')
        .select('*').in('user_id', owners).order('start_date', { ascending: false }).order('id').abortSignal(signal));
      if (error) throw error;
      return data ?? [];
    }),
  });
  const pairs = pairList.data ?? [];
  const roosters = hens.filter(h => h.hen_type === 'rooster' && h.selectable);
  const selectedSpecies = roosters.find(r => r.id === form.rooster_id)?.species ??
    hens.find(h => form.hen_ids.includes(h.id))?.species;
  const hensOnly = hens.filter(h => h.hen_type === 'hen' && h.selectable &&
    (!selectedSpecies || h.species === selectedSpecies));
  const validPair = form.name.trim() && isIsoDay(form.start_date) &&
    (!form.rooster_id || roosters.some(r => r.id === form.rooster_id)) &&
    form.hen_ids.length > 0 && form.hen_ids.every(id => hensOnly.some(h => h.id === id));

  const create = useMutation({
    mutationFn: async () => {
      if (!user?.id) throw new Error('Ej inloggad');
      if (!validPair) throw new Error('Ange namn, startdatum och minst en tillgänglig hona av samma art.');
      const { error } = await supabase.from('breeding_pairs').insert({
        user_id: user.id,
        name: form.name.trim(),
        rooster_id: form.rooster_id || null,
        hen_ids: form.hen_ids,
        start_date: form.start_date,
        goal: form.goal || null,
        notes: form.notes || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['breeding_pairs'] });
      toast({ title: 'Avelspar skapat ✓' });
      setOpen(false);
      setForm({ name: '', rooster_id: '', hen_ids: [], start_date: todayLocal(), goal: '', notes: '' });
    },
    onError: (e: Error) => toast({ title: 'Kunde inte spara', description: e.message, variant: 'destructive' }),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      if (!user?.id) throw new Error('Ej inloggad');
      const { error } = await supabase.from('breeding_pairs').delete().eq('id', id).eq('user_id', user.id).select('id').single();
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['breeding_pairs'] });
      queryClient.invalidateQueries({ queryKey: ['hatch_sessions'] });
      queryClient.invalidateQueries({ queryKey: ['hatchings'] });
      queryClient.invalidateQueries({ queryKey: ['hatch-statistics'] });
      toast({ title: 'Avelsparet är borttaget' });
    },
    onError: () => toast({ title: 'Kunde inte ta bort avelsparet', variant: 'destructive' }),
  });

  const chooseRooster = (id: string) => {
    const species = roosters.find(r => r.id === id)?.species;
    setForm(f => ({ ...f, rooster_id: id,
      hen_ids: species ? f.hen_ids.filter(hid => hens.some(h => h.id === hid && h.species === species)) : f.hen_ids }));
  };

  const toggleHen = (id: string) => {
    setForm(f => ({ ...f, hen_ids: f.hen_ids.includes(id) ? f.hen_ids.filter(x => x !== id) : [...f.hen_ids, id] }));
  };

  const henName = (id: string) => hens.find(h => h.id === id)?.name || '–';
  if (stock.isError || pairList.isError) return <QueryNotice title="Kunde inte läsa avelsparen"
    onRetry={() => { void stock.refetch(); void pairList.refetch(); }} />;
  if (stock.isPending || pairList.isPending) return <Skeleton className="h-32" />;

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button className="rounded-xl gap-2"><Plus className="h-4 w-4" /> Nytt avelspar</Button>
          </DialogTrigger>
          <DialogContent aria-describedby={undefined} className="sm:max-w-md rounded-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle className="font-serif">Nytt avelspar</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="pair-name" className="text-xs">Namn på paret</Label>
                <Input id="pair-name" maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="T.ex. Linje A 2026" className="rounded-xl" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs" htmlFor="pair-male">Hane</Label>
                <select id="pair-male" className="w-full min-h-11 rounded-xl border bg-background px-3 text-base" value={form.rooster_id} onChange={e => chooseRooster(e.target.value)}>
                  <option value="">Ingen hane</option>
                  {roosters.map(r => <option key={r.id} value={r.id}>{r.name} · {isSpecies(r.species) ? hatchSpecies[r.species].label : ''}{r.breed ? ' · ' + r.breed : ''}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Honor i avelsgruppen (minst en)</Label>
                <div className="border border-border/60 rounded-xl p-2 max-h-48 overflow-y-auto space-y-1">
                  {hensOnly.length === 0 ? (
                    <p className="text-xs text-muted-foreground p-2">Inga aktiva honor av samma art</p>
                  ) : hensOnly.map(h => (
                    <label key={h.id} className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-muted/50 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.hen_ids.includes(h.id)}
                        onChange={() => toggleHen(h.id)}
                        className="accent-primary"
                      />
                      <span className="text-sm">{h.name} · {isSpecies(h.species) ? hatchSpecies[h.species].label : ''}{h.breed ? ` · ${h.breed}` : ''}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <PairPreview roosterId={form.rooster_id} henIds={form.hen_ids} />
                <Label htmlFor="pair-start" className="text-xs">Startdatum</Label>
                <Input id="pair-start" type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} className="rounded-xl" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pair-goal" className="text-xs">Avelsmål</Label>
                <Input id="pair-goal" value={form.goal} onChange={(e) => setForm({ ...form, goal: e.target.value })} placeholder="T.ex. Storlek, läggförmåga, färg" className="rounded-xl" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pair-note" className="text-xs">Anteckningar</Label>
                <Textarea id="pair-note" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="rounded-xl min-h-[60px]" />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" className="rounded-xl" onClick={() => setOpen(false)}>Avbryt</Button>
              <Button className="rounded-xl" disabled={!validPair || create.isPending} onClick={() => create.mutate()}>
                {create.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Spara'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {pairs.length === 0 ? (
        <EmptyState
          icon={Heart}
          title="Inga avelspar ännu"
          description="Skapa avelspar för att hålla koll på vilka djur som hör till varje kull."
        />
      ) : (
        <div className="space-y-2">
          {pairs.map(p => (
            <Card key={p.id} className="border-border/50">
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h3 className="font-serif text-base text-foreground">{p.name}</h3>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {p.rooster_id && (
                        <Badge variant="outline" className="text-[10px]">🐓 {henName(p.rooster_id)}</Badge>
                      )}
                      {(p.hen_ids || []).map((hid: string) => (
                        <Badge key={hid} variant="outline" className="text-[10px]">🐔 {henName(hid)}</Badge>
                      ))}
                    </div>
                    {p.goal && <p className="text-xs text-muted-foreground mt-2"><strong>Mål:</strong> {p.goal}</p>}
                    {p.notes && <p className="text-xs text-muted-foreground mt-1">{p.notes}</p>}
                    <p className="text-[10px] text-muted-foreground mt-2">
                      Sedan {p.start_date}
                      {p.end_date && ` – ${p.end_date}`}
                    </p>
                  </div>
                  {p.user_id === user?.id && <Button size="icon" variant="ghost" className="h-10 w-10 rounded-lg" disabled={del.isPending} onClick={() => {
                    if (confirm("Ta bort avelsparet? Kopplingen till registrerade kullar försvinner.")) del.mutate(p.id);
                  }} aria-label={'Ta bort ' + p.name}>
                    <Trash2 className="h-4 w-4 text-destructive/70" />
                  </Button>}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function HatchSessionsTab() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: '', breeding_pair_id: '', incubator_type: '', species: 'chicken', breed: '',
    set_date: todayLocal(),
    eggs_set: '', eggs_fertile: '', eggs_hatched: '',
    temperature_avg: '', humidity_avg: '', notes: '',
  });

  const options = useQuery({
    queryKey: ['breeding_pairs', 'for-hatch', user?.id],
    enabled: open && !!user?.id,
    staleTime: 0,
    queryFn: () => getPairsForHatch(user!.id),
  });
  const pairs = options.data?.filter(p => p.species.every(s => s === form.species)) ?? [];
  const { data: batches = [], isSuccess: linked } = useQuery({ queryKey: ['hatchings'], queryFn: api.getHatchings });
  const history = useQuery({
    queryKey: ['hatch_sessions', 'history', user?.id],
    networkMode: 'always',
    queryFn: () => withRequestTimeout(async signal => {
      const owners = await getFarmUserIds();
      const [results, pairNames] = await Promise.all([
        selectAll(() => supabase.from('hatch_sessions')
          .select('*').in('user_id', owners).order('set_date', { ascending: false }).order('id').abortSignal(signal)),
        selectAll(() => supabase.from('breeding_pairs')
          .select('id,name').in('user_id', owners).order('id').abortSignal(signal)),
      ]);
      if (results.error) throw results.error;
      if (pairNames.error) throw pairNames.error;
      const names = new Map(pairNames.data?.map(pair => [pair.id, pair.name]));
      return results.data?.map(session => ({ ...session, pairName: names.get(session.breeding_pair_id) })) ?? [];
    }),
  });
  const sessions = history.data ?? [];

  const create = useMutation({
    mutationFn: async () => {
      if (!user?.id) throw new Error('Ej inloggad');
      const total = Number(form.eggs_set);
      const fertile = form.eggs_fertile ? Number(form.eggs_fertile) : total;
      const hatched = Number(form.eggs_hatched);
      if (form.breeding_pair_id && (!options.isSuccess || !pairs.some(p => p.id === form.breeding_pair_id))) {
        throw new Error('Välj ett avelspar av rätt art på ditt konto.');
      }
      if (!form.name.trim() || !isSpecies(form.species) || !isIsoDay(form.set_date) || form.set_date > todayLocal() || !form.eggs_hatched ||
          ![total, fertile, hatched].every(Number.isInteger) || total < 1 || total > 1000 ||
          hatched < 0 || hatched > fertile || fertile > total) {
        throw new Error('Kontrollera datum och antal insatta, befruktade och kläckta ägg.');
      }
      if ((form.temperature_avg && (!Number.isFinite(Number(form.temperature_avg)) || Math.abs(Number(form.temperature_avg)) > 999.9)) ||
          (form.humidity_avg && (!Number.isFinite(Number(form.humidity_avg)) || Number(form.humidity_avg) < 0 || Number(form.humidity_avg) > 100))) {
        throw new Error('Kontrollera temperaturen och ange luftfuktigheten mellan 0 och 100 procent.');
      }
      const { error } = await supabase.from('hatch_sessions').insert({
        species: form.species, breed: form.breed.trim() || null, status: 'hatched',
        user_id: user.id,
        name: form.name.trim(),
        breeding_pair_id: form.breeding_pair_id || null,
        incubator_type: form.incubator_type.trim() || null,
        set_date: form.set_date,
        eggs_set: total,
        eggs_fertile: form.eggs_fertile ? Number(form.eggs_fertile) : null,
        eggs_hatched: hatched,
        temperature_avg: form.temperature_avg ? Number(form.temperature_avg) : null,
        humidity_avg: form.humidity_avg ? Number(form.humidity_avg) : null,
        notes: form.notes || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hatch_sessions'] });
      queryClient.invalidateQueries({ queryKey: ['hatch-statistics'] });
      toast({ title: 'Kläckresultatet är sparat' });
      setOpen(false);
      setForm({
        name: '', breeding_pair_id: '', incubator_type: '', species: 'chicken', breed: '',
        set_date: todayLocal(),
        eggs_set: '', eggs_fertile: '', eggs_hatched: '',
        temperature_avg: '', humidity_avg: '', notes: '',
      });
    },
    onError: (e: Error) => toast({ title: 'Kunde inte spara', description: e.message, variant: 'destructive' }),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      if (!user?.id || !linked || batches.some(batch => batch.outcome_session_id === id)) throw new Error('Resultatet är länkat till en kull.');
      const { error } = await supabase.from('hatch_sessions').delete().eq('id', id).eq('user_id', user.id).select('id').single();
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hatch_sessions'] });
      queryClient.invalidateQueries({ queryKey: ['hatch-statistics'] });
    },
    onError: () => toast({ title: 'Kunde inte ta bort resultatet', description: 'Kontrollera att det inte är länkat till en kull eller en fågel.', variant: 'destructive' }),
  });

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button className="rounded-xl gap-2"><Plus className="h-4 w-4" /> Lägg till äldre resultat</Button>
          </DialogTrigger>
          <DialogContent aria-describedby={undefined} className="sm:max-w-md rounded-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle className="font-serif">Tidigare kläckresultat</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="past-name" className="text-xs">Namn</Label>
                <Input id="past-name" maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="T.ex. Kläckning maj-26" className="rounded-xl" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs" htmlFor="past-species">Art</Label>
                <select id="past-species" className="w-full bg-background rounded-xl border p-2 text-sm" value={form.species} onChange={event => setForm({...form,species:event.target.value,breed:'',breeding_pair_id:''})}>
                  {speciesKeys.map(key => <option key={key} value={key}>{hatchSpecies[key].label}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs" htmlFor="past-breed">Ras</Label>
                <Input id="past-breed" value={form.breed} maxLength={80} onChange={event => setForm({...form,breed:event.target.value})} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="past-set" className="text-xs">Insatt datum</Label>
                  <Input id="past-set" max={todayLocal()} type="date" value={form.set_date} onChange={(e) => setForm({ ...form, set_date: e.target.value })} className="rounded-xl" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="past-eggs" className="text-xs">Ägg insatta</Label>
                  <Input id="past-eggs" max={1000} type="number" min={1} value={form.eggs_set} onChange={(e) => setForm({ ...form, eggs_set: e.target.value })} className="rounded-xl" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs" htmlFor="past-pair">Avelspar (valfritt)</Label>
                <select id="past-pair" className="w-full min-h-11 rounded-xl border bg-background px-3 text-base" value={form.breeding_pair_id}
                  onChange={e => setForm({ ...form, breeding_pair_id: e.target.value })}>
                  <option value="">Inget par</option>
                  {pairs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                {options.isLoading && <p role="status">Läser avelspar…</p>}
                {options.isError && <QueryNotice title="Avelsparen kunde inte läsas" onRetry={() => void options.refetch()} />}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="past-machine" className="text-xs">Inkubator</Label>
                <Input id="past-machine" maxLength={80} value={form.incubator_type} onChange={(e) => setForm({ ...form, incubator_type: e.target.value })} placeholder="T.ex. Brinsea Mini II" className="rounded-xl" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="past-fertile" className="text-xs">Befruktade</Label>
                  <Input id="past-fertile" max={Number(form.eggs_set)} type="number" min={0} value={form.eggs_fertile} onChange={(e) => setForm({ ...form, eggs_fertile: e.target.value })} className="rounded-xl" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="past-chicks" className="text-xs">Kläckta</Label>
                  <Input id="past-chicks" max={Number(form.eggs_fertile || form.eggs_set)} type="number" min={0} value={form.eggs_hatched} onChange={(e) => setForm({ ...form, eggs_hatched: e.target.value })} className="rounded-xl" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="past-temperature" className="text-xs">Snitt-temp (°C)</Label>
                  <Input id="past-temperature" type="number" step="0.1" value={form.temperature_avg} onChange={(e) => setForm({ ...form, temperature_avg: e.target.value })} className="rounded-xl" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="past-humidity" className="text-xs">Snitt-fukt (%)</Label>
                  <Input id="past-humidity" min={0} max={100} type="number" step="0.1" value={form.humidity_avg} onChange={(e) => setForm({ ...form, humidity_avg: e.target.value })} className="rounded-xl" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="past-note" className="text-xs">Anteckningar</Label>
                <Textarea id="past-note" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="rounded-xl min-h-[60px]" />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" className="rounded-xl" onClick={() => setOpen(false)}>Avbryt</Button>
              <Button className="rounded-xl" disabled={!form.name.trim() || !form.eggs_set || !form.eggs_hatched || create.isPending} onClick={() => create.mutate()}>
                {create.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Spara'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {history.isPending ? (
        <Skeleton className="h-32" />
      ) : history.isError ? <QueryNotice title="Det gick inte att läsa historiken" onRetry={() => void history.refetch()} /> : sessions.length === 0 ? (
        <EmptyState
          icon={Baby}
          title="Inga kläckningar loggade"
          description="Logga insättning, befruktning, kläckning och tempvärden för att över tid se din kläckningsstatistik."
        />
      ) : (
        <div className="space-y-2">
          {sessions.map(s => {
            const successRate = s.eggs_set > 0 && s.eggs_hatched != null
              ? Math.round((s.eggs_hatched / s.eggs_set) * 100)
              : null;
            return (
              <Card key={s.id} className="border-border/50">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <h3 className="font-serif text-base text-foreground">{s.name}</h3>
                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                        <Badge variant="outline" className="text-[10px] gap-1">
                          <Egg className="h-3 w-3" /> Satt: {s.eggs_set}
                        </Badge>
                        {s.eggs_fertile != null && (
                          <Badge variant="outline" className="text-[10px]">Befr: {s.eggs_fertile}</Badge>
                        )}
                        {s.eggs_hatched != null && (
                          <Badge variant="outline" className="text-[10px] bg-success/10 text-success border-success/30">
                            Kläckta: {s.eggs_hatched}
                          </Badge>
                        )}
                        {successRate != null && (
                          <Badge variant="outline" className="text-[10px] bg-primary/10 text-primary border-primary/30">
                            {successRate}% kläckta
                          </Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-2 flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        Insatt {s.set_date}
                        {s.actual_hatch_date && ` · kläckning ${s.actual_hatch_date}`}
                      </p>
                      <p className="text-xs text-muted-foreground break-words">{[isSpecies(s.species) && hatchSpecies[s.species].label, s.breed, s.incubator_type].filter(Boolean).join(' · ')}</p>
                      {s.pairName && (
                        <p className="text-[11px] text-muted-foreground mt-0.5">Avelspar: {s.pairName}</p>
                      )}
                      {s.notes && <p className="text-xs text-muted-foreground mt-1">{s.notes}</p>}
                    </div>
                    {linked && s.user_id === user?.id && !batches.some(batch => batch.outcome_session_id === s.id) &&
                    <Button size="icon" variant="ghost" className="h-10 w-10 rounded-lg" disabled={del.isPending} onClick={() => { if (confirm("Ta bort det äldre resultatet?")) del.mutate(s.id); }} aria-label={'Ta bort ' + s.name}>
                      <Trash2 className="h-4 w-4 text-destructive/70" />
                    </Button>}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function Breeding() {
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab');
  const tab = ['pairs', 'insights', 'hatches'].includes(requested ?? '') ? requested! : 'hatching';
  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <PageHeader title="Avel & kläckning" emoji="🐣" />
      <Tabs value={tab} onValueChange={v => {
        const next = new URLSearchParams(params);
        next.set('tab', v);
        setParams(next, { replace: true });
      }}>
        <TabsList className="grid h-auto grid-cols-4 w-full sm:max-w-lg">
          <TabsTrigger className="min-h-10 px-1 text-xs sm:text-sm" value="hatching">Kullar</TabsTrigger>
          <TabsTrigger className="min-h-10 px-1 text-xs sm:text-sm" value="pairs">Avel</TabsTrigger>
          <TabsTrigger className="min-h-10 px-1 text-xs sm:text-sm" value="insights">Analys</TabsTrigger>
          <TabsTrigger className="min-h-10 px-1 text-xs sm:text-sm" value="hatches">Historik</TabsTrigger>
        </TabsList>
        <TabsContent value="hatching" className="mt-5"><HatchingPage /></TabsContent>
        <TabsContent value="pairs" className="mt-5">
          <PremiumGate feature="Avel" featureKey="breeding" blur={false}><PairsTab /></PremiumGate>
        </TabsContent>
        <TabsContent value="insights" className="mt-5">
          <PremiumGate feature="Avelsanalys" featureKey="breeding" blur={false}>
            <div className="space-y-5"><BreedingInsights /><BreedingAnalysisCard /></div>
          </PremiumGate>
        </TabsContent>
        <TabsContent value="hatches" className="mt-5">
          <PremiumGate feature="Kläckningshistorik" featureKey="hatching" blur={false}><HatchSessionsTab /></PremiumGate>
        </TabsContent>
      </Tabs>
    </div>
  );
}
