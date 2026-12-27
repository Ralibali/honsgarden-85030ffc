import MoveBirds from '@/components/flockExtras/MoveBirds';
import { SpeciesField } from '@/components/flockExtras/BirdDetails';
import { speciesLabel, stageLabel } from '@/components/flockExtras/birds';
import { ShellEgg } from '@/components/eggs/ShellEgg';
import { HenShellSelect } from '@/components/eggs/ShellColors';
import { shellColorLabel } from '@/lib/eggColors';
import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Plus, Bird, Loader2, Trash2, ChevronRight, Feather, FolderPlus, MoreHorizontal, Search } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { toast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import HenAvatar from '@/components/HenAvatar';
import { isPullet, isRooster, isLayingHen, isPulletReadyToLay } from '@/lib/henHelpers';
import PageHeader from '@/components/PageHeader';
import QueryNotice from '@/components/QueryNotice';
import { useAuth } from '@/hooks/useAuth';
import { readActiveFlockId, resolveFlockIdForHenCreate, writeActiveFlockId } from '@/lib/flockSelection';
import { trackFirstHenIfNew } from '@/lib/analytics';
import { batchHenNames, MAX_HEN_BATCH } from '@/lib/henBatch';

// Large flocks render in steps so hundreds of cards do not block the page.
const HEN_PAGE_SIZE = 60;

export default function Hens() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [showInactive, setShowInactive] = useState(false);
  const [tab, setTab] = useState('alla');
  const [selectedFlock, setSelectedFlock] = useState<string | null>(() => searchParams.get('flock'));
  const [assignHen, setAssignHen] = useState('');
  const [henSearch, setHenSearch] = useState('');
  const [visibleHenCount, setVisibleHenCount] = useState(HEN_PAGE_SIZE);

  // Hen dialog
  const [henDialogOpen, setHenDialogOpen] = useState(false);
  const [henForm, setHenForm] = useState({ species: 'chicken', name: '', breed: '', color: '', shell_color: '', birth_date: '', notes: '', hen_type: 'hen', flock_id: '' });
  const [henQuantity, setHenQuantity] = useState('1');

  // Flock dialog
  const [flockDialogOpen, setFlockDialogOpen] = useState(false);
  const [flockForm, setFlockForm] = useState({ name: '', description: '' });

  // Quick add flock inline
  const [quickFlockName, setQuickFlockName] = useState('');
  const [showQuickFlock, setShowQuickFlock] = useState(false);

  // Edit flock dialog
  const [editFlockId, setEditFlockId] = useState<string | null>(null);

  const { data: hens = [], isLoading: hensLoading, isError: hensError, refetch: reloadHens } = useQuery({
    queryKey: ['hens'],
    queryFn: () => api.getHens(),
  });

  const { data: flocks = [], isLoading: flocksLoading, isError: flocksError, refetch: reloadFlocks } = useQuery({
    queryKey: ['flocks'],
    queryFn: () => api.getFlocks(),
  });

  const isLoading = hensLoading || flocksLoading;

  const preferredFlockId = resolveFlockIdForHenCreate({
    preferredFlockId: selectedFlock || readActiveFlockId(user?.id),
    flocks,
  });
  const preferredFlockName = flocks.find((flock) => flock.id === preferredFlockId)?.name;

  useEffect(() => {
    const flock = searchParams.get('flock');
    if (flock) setSelectedFlock(flock);
    const create = searchParams.get('create');
    if (create !== 'flock' && create !== 'hen') return;
    if (create === 'flock') setFlockDialogOpen(true);
    if (create === 'hen') setHenDialogOpen(true);
    const next = new URLSearchParams(searchParams);
    next.delete('create');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (!henDialogOpen || !preferredFlockId) return;
    setHenForm((prev) => (prev.flock_id ? prev : { ...prev, flock_id: preferredFlockId }));
  }, [henDialogOpen, preferredFlockId]);

  const createHenMutation = useMutation({
    mutationFn: async ({ data, names }: { data: Parameters<typeof api.createHen>[0]; names: string[] }) => {
      if (!data.flock_id) {
        const defaultFlock = await api.getOrCreateDefaultFlock(
          selectedFlock || readActiveFlockId(user?.id),
        );
        data.flock_id = defaultFlock.id;
      }
      if (names.length > 1) {
        const { name: _name, ...shared } = data;
        return api.createHens(shared, names);
      }
      await api.createHen(data);
      return 1;
    },
    onSuccess: async (created) => {
      queryClient.invalidateQueries({ queryKey: ['hens'] });
      queryClient.invalidateQueries({ queryKey: ['flocks'] });
      queryClient.invalidateQueries({ queryKey: ['coop-settings'] });
      trackFirstHenIfNew('hens_page');
      // Sync hen count to coop settings
      try {
        const allHens = await api.getHens();
        const activeCount = (allHens).filter(isLayingHen).length;
        await api.updateCoopSettings({ hen_count: activeCount });
      } catch (err) {
        console.warn('[Hens] Kunde inte synka antal hönor till coop_settings efter create:', err);
      }
      const labelMap: Record<string, string> = { hen: 'Höna tillagd! 🐔', rooster: 'Tupp tillagd! 🐓', pullet: 'Unghöna tillagd! 🐣', chick: 'Kyckling tillagd!' };
      const pluralMap: Record<string, string> = { hen: 'höns', rooster: 'tuppar', pullet: 'unghöns', chick: 'kycklingar' };
      toast({ title: henForm.species !== 'chicken' ? (created === 1 ? 'Fågel tillagd' : created + ' fåglar tillagda') : created > 1 ? `${created} ${pluralMap[henForm.hen_type] ?? 'djur'} tillagda! 🐔` : labelMap[henForm.hen_type] ?? 'Tillagd!' });
      setHenDialogOpen(false);
      setHenQuantity('1');
      setHenForm({
        species: 'chicken',
        name: '',
        breed: '',
        color: '', shell_color: '',
        birth_date: '',
        notes: '',
        hen_type: 'hen',
        flock_id: preferredFlockId || '',
      });
    },
    onError: (err: Error) => toast({ title: 'Fel', description: err.message, variant: 'destructive' }),
  });

  const updateHenMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Parameters<typeof api.updateHen>[1] }) => {
      const updated = await api.updateHen(id, data);
      if ((data.hen_type && updated.hen_type !== data.hen_type) || ('flock_id' in data && updated.flock_id !== data.flock_id)) {
        throw new Error('Fågeln kunde inte uppdateras.');
      }
      return updated;
    },
    onError: () => toast({ title: 'Kontrollera behörigheten och försök igen.', variant: 'destructive' }),
    onSuccess: updated => {
      queryClient.invalidateQueries({ queryKey: ['hens'] });
      queryClient.invalidateQueries({ queryKey: ['hen-profile', updated.id] });
      toast({ title: 'Uppdaterad!' });
    },
  });

  const deleteHenMutation = useMutation({
    mutationFn: (id: string) => api.deleteHen(id),
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: ['hens'] });
      queryClient.invalidateQueries({ queryKey: ['coop-settings'] });
      try {
        const allHens = await api.getHens();
        const activeCount = (allHens).filter(isLayingHen).length;
        await api.updateCoopSettings({ hen_count: activeCount });
      } catch (err) {
        console.warn('[Hens] Kunde inte synka antal hönor till coop_settings efter delete:', err);
      }
      toast({ title: 'Borttagen' });
    },
  });

  const createFlockMutation = useMutation({
    mutationFn: (data: Parameters<typeof api.createFlock>[0]) => api.createFlock(data),
    onSuccess: (flock) => {
      queryClient.invalidateQueries({ queryKey: ['flocks'] });
      writeActiveFlockId(user?.id, flock.id);
      setSelectedFlock(flock.id);
      setHenForm((prev) => ({ ...prev, flock_id: flock.id }));
      toast({ title: 'Flock skapad! 🐔' });
      setFlockDialogOpen(false);
      setFlockForm({ name: '', description: '' });
      setQuickFlockName('');
      setShowQuickFlock(false);
    },
    onError: (err: Error) => toast({ title: 'Fel', description: err.message, variant: 'destructive' }),
  });

  const deleteFlockMutation = useMutation({
    mutationFn: (id: string) => api.deleteFlock(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['flocks'] });
      queryClient.invalidateQueries({ queryKey: ['hens'] });
      toast({ title: 'Flock borttagen' });
      setSelectedFlock(null);
    },
  });

  const batchQuantity = Math.min(MAX_HEN_BATCH, Math.max(1, Math.trunc(Number(henQuantity)) || 1));
  const batchPreview = batchQuantity > 1 ? batchHenNames(henForm.name, batchQuantity, hens.map((h) => h.name)) : [];

  const handleCreateHen = (e: React.FormEvent) => {
    e.preventDefault();
    if (!henForm.name.trim() || createHenMutation.isPending) return;
    const names = batchQuantity > 1 ? batchHenNames(henForm.name.trim(), batchQuantity, hens.map((h) => h.name)) : [henForm.name.trim()];
    if (names.length === 0) return;
    createHenMutation.mutate({ names, data: {
      name: names[0],
      species: henForm.species,
      breed: henForm.breed || null,
      color: henForm.color || null,
      shell_color: ['rooster', 'chick'].includes(henForm.hen_type) ? null : henForm.shell_color || null,
      birth_date: henForm.birth_date || null,
      notes: henForm.notes || null,
      hen_type: henForm.hen_type,
      flock_id: henForm.flock_id || null,
    } });
  };

  const handleCreateFlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!flockForm.name.trim() || createFlockMutation.isPending) return;
    createFlockMutation.mutate({
      name: flockForm.name.trim(),
      description: flockForm.description || null,
    });
  };

  const handleQuickCreateFlock = () => {
    if (!quickFlockName.trim()) return;
    createFlockMutation.mutate({ name: quickFlockName.trim(), description: null });
  };

  const activeHens = hens.filter((h) => h.is_active);
  const filteredHens = showInactive ? hens : activeHens;

  const getDisplayHens = () => {
    if (selectedFlock) return filteredHens.filter((h) => h.flock_id === selectedFlock);
    if (tab === 'utan') return filteredHens.filter((h) => !h.flock_id);
    if (tab === 'tuppar') return filteredHens.filter(isRooster);
    if (tab === 'unghons') return filteredHens.filter(isPullet);
    return filteredHens;
  };

  const displayHens = getDisplayHens();
  const henSearchTerm = henSearch.trim().toLocaleLowerCase('sv-SE');
  const matchingHens = henSearchTerm
    ? displayHens.filter((h) => [h.name, h.breed, h.color, speciesLabel(h.species)].some((v) => v?.toLocaleLowerCase('sv-SE').includes(henSearchTerm)))
    : displayHens;
  const shownHens = matchingHens.slice(0, visibleHenCount);
  const roosters = filteredHens.filter(isRooster);
  const pullets = filteredHens.filter(isPullet);
  const layingHens = filteredHens.filter((h) => h.hen_type !== 'chick' && !isRooster(h) && !isPullet(h));

  const mixed = hens.some(bird => bird.species && bird.species !== 'chicken');
  const chicks = filteredHens.filter(bird => bird.hen_type === 'chick');
  const counts = [
    layingHens.length + (mixed ? ' värpande' : ' värphöns'),
    pullets.length && pullets.length + (mixed ? ' unga honor' : ' unghöns'),
    chicks.length && chicks.length + (mixed ? ' ungar' : ' kycklingar'),
    roosters.length + (mixed ? ' hanar' : ' tuppar'),
    flocks.length + (flocks.length === 1 ? ' flock' : ' flockar'),
  ].filter(Boolean).join(' · ');

  if (hensError || flocksError) return <QueryNotice title="Kunde inte läsa dina hönor och flockar" onRetry={() => { void reloadHens(); void reloadFlocks(); }} />;

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto space-y-4 animate-fade-in">
        <Skeleton className="h-10 w-48" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[1, 2, 3].map(i => <Skeleton key={i} className="h-40" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-5 animate-fade-in">
      {/* Header */}
      <a className="inline-block text-sm text-primary underline" href="/verktyg/flockplanerare">Mina flockplaner</a>
      <PageHeader
        title={selectedFlock ? (flocks).find((f) => f.id === selectedFlock)?.name || 'Flock' : mixed ? 'Mina fåglar' : 'Mina Hönor'}
        emoji="🐔"
        subtitle={counts}
        actions={(
          <div className="flex gap-2">
            <Button variant="outline" className="gap-2 rounded-xl" onClick={() => setFlockDialogOpen(true)}>
              <FolderPlus className="h-4 w-4" />
              <span className="hidden sm:inline">Ny flock</span>
              <span className="sm:hidden">Flock</span>
            </Button>
            <Button className="gap-2 rounded-xl" onClick={() => setHenDialogOpen(true)}>
              <Plus className="h-4 w-4" />
              Lägg till
            </Button>
          </div>
        )}
      />
          <Dialog open={flockDialogOpen} onOpenChange={setFlockDialogOpen}>
            <DialogContent className="rounded-2xl">
              <DialogHeader>
                <DialogTitle className="font-serif text-lg">Skapa flock</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleCreateFlock} className="space-y-4 pt-2">
                <div>
                  <Label htmlFor="flock-name">Namn *</Label>
                  <Input id="flock-name" className="mt-1.5 rounded-xl" value={flockForm.name} onChange={(e) => setFlockForm({ ...flockForm, name: e.target.value })} placeholder="T.ex. Stora hönsgården" required />
                </div>
                <div>
                  <Label htmlFor="flock-description">Beskrivning</Label>
                  <Textarea id="flock-description" className="mt-1.5 rounded-xl resize-none" rows={2} value={flockForm.description} onChange={(e) => setFlockForm({ ...flockForm, description: e.target.value })} placeholder="Valfri beskrivning" />
                </div>
                {createFlockMutation.isError && <p role="alert" className="text-sm text-destructive">Flocken kunde inte sparas. Kontrollera anslutningen och försök igen.</p>}
                <Button type="submit" className="w-full rounded-xl h-10" disabled={createFlockMutation.isPending || !flockForm.name.trim()}>
                  {createFlockMutation.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                  Skapa flock
                </Button>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={henDialogOpen} onOpenChange={setHenDialogOpen}>
            <DialogContent className="rounded-2xl">
              <DialogHeader>
                <DialogTitle className="font-serif text-lg">Lägg till fågel</DialogTitle>
                <DialogDescription>Välj art och typen av fågel. Ange ett större antal för att numrera flera med samma namn.</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreateHen} className="space-y-4 pt-2">
                <SpeciesField value={henForm.species} onChange={species => setHenForm({ ...henForm, species })} />
                <div className="grid grid-cols-2 gap-2">
                  {(['hen', 'pullet', 'rooster', 'chick'] as const).map(type => (
                    <button type="button" key={type}
                      onClick={() => setHenForm({ ...henForm, hen_type: type })}
                      aria-pressed={henForm.hen_type === type}
                      className="rounded-xl border px-2 py-3 text-sm font-medium text-muted-foreground aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary">
                      {type === 'hen' && henForm.species === 'chicken' ? 'Värphöna' : stageLabel(type, henForm.species)}
                    </button>
                  ))}
                </div>
                {['pullet', 'chick'].includes(henForm.hen_type) && (
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Ungdjur räknas med i värpstatistiken först när du markerar dem som värpande.
                  </p>
                )}

                <div className="grid grid-cols-[1fr_6rem] gap-3">
                  <div>
                    <Label htmlFor="hen-name">{batchQuantity > 1 ? 'Namn (numreras) *' : 'Namn *'}</Label>
                    <Input id="hen-name" className="mt-1.5 rounded-xl" value={henForm.name} onChange={(e) => setHenForm({ ...henForm, name: e.target.value })} placeholder={batchQuantity > 1 ? 'T.ex. Höna' : henForm.hen_type === 'rooster' ? 'T.ex. Gustav' : 'T.ex. Greta'} required />
                  </div>
                  <div>
                    <Label htmlFor="hen-quantity">Antal</Label>
                    <Input id="hen-quantity" className="mt-1.5 rounded-xl" type="number" inputMode="numeric" min={1} max={MAX_HEN_BATCH} step={1} value={henQuantity} onChange={(e) => setHenQuantity(e.target.value)} />
                  </div>
                </div>
                {batchQuantity > 1 && (
                  <p className="text-[11px] text-muted-foreground/80 -mt-2 leading-relaxed">
                    {batchPreview.length > 0
                      ? `Skapar ${batchQuantity} st: ${batchPreview[0]} … ${batchPreview[batchPreview.length - 1]}. Ras, färg, flock och födelsedatum gäller alla. Du kan byta namn på enskilda senare.`
                      : `Skriv ett namn så numreras de ${batchQuantity} djuren automatiskt.`}
                  </p>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="hen-breed">Ras</Label>
                    <Input id="hen-breed" className="mt-1.5 rounded-xl" value={henForm.breed} onChange={(e) => setHenForm({ ...henForm, breed: e.target.value })} placeholder="T.ex. Leghorn" />
                  </div>
                  <div>
                    <Label htmlFor="hen-color">Färg</Label>
                    <Input id="hen-color" className="mt-1.5 rounded-xl" value={henForm.color} onChange={(e) => setHenForm({ ...henForm, color: e.target.value })} placeholder="T.ex. Brun" />
                  </div>
                {!['rooster', 'chick'].includes(henForm.hen_type) && <HenShellSelect value={henForm.shell_color} onChange={value=>setHenForm({...henForm,shell_color:value})} />}
                </div>

                <div>
                  <Label htmlFor="hen-flock">Flock</Label>
                  <Select value={henForm.flock_id} onValueChange={(v) => setHenForm({ ...henForm, flock_id: v === 'auto' ? '' : v })}>
                    <SelectTrigger id="hen-flock" className="mt-1.5 rounded-xl">
                      <SelectValue placeholder={preferredFlockName ? `Automatisk (${preferredFlockName})` : 'Automatisk (Min flock)'} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="auto">🏠 Automatisk ({preferredFlockName || 'Min flock'})</SelectItem>
                      {(flocks).map((f) => (
                        <SelectItem key={f.id} value={f.id}>🐔 {f.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-[10px] text-muted-foreground mt-1">Lämna som automatisk för att placera i standardflocken</p>
                </div>

                <div>
                  <Label htmlFor="hen-birth-date">Födelsedatum</Label>
                  <Input id="hen-birth-date" className="mt-1.5 rounded-xl" type="date" value={henForm.birth_date} onChange={(e) => setHenForm({ ...henForm, birth_date: e.target.value })} />
                </div>

                <div>
                  <Label htmlFor="hen-notes">Anteckningar</Label>
                  <Input id="hen-notes" className="mt-1.5 rounded-xl" value={henForm.notes} onChange={(e) => setHenForm({ ...henForm, notes: e.target.value })} placeholder="Valfria anteckningar" />
                </div>

                {createHenMutation.isError && <p role="alert" className="text-sm text-destructive">{createHenMutation.error.message || 'Kunde inte spara. Försök igen.'}</p>}
                <Button type="submit" className="w-full rounded-xl h-10" disabled={createHenMutation.isPending || !henForm.name.trim()}>
                  {createHenMutation.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                  {batchQuantity > 1 ? `Lägg till ${batchQuantity} st` : `Lägg till ${stageLabel(henForm.hen_type, henForm.species).toLowerCase()}`}
                </Button>
              </form>
            </DialogContent>
          </Dialog>

      {/* Quick add flock inline */}
      <div className="flex items-center gap-2 flex-wrap">
        {!showQuickFlock ? (
          <Button
            variant="ghost"
            size="sm"
            className="rounded-xl text-xs gap-1.5 text-muted-foreground hover:text-primary"
            onClick={() => setShowQuickFlock(true)}
          >
            <FolderPlus className="h-3.5 w-3.5" />
            Snabbskapa flock
          </Button>
        ) : (
          <div className="flex items-center gap-2 bg-card border border-border/50 rounded-xl p-1.5 pl-3 shadow-sm">
            <Input
              className="h-7 text-xs rounded-lg border-0 bg-transparent p-0 w-36 sm:w-52 focus-visible:ring-0"
              placeholder="Flocknamn..."
              value={quickFlockName}
              onChange={(e) => setQuickFlockName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleQuickCreateFlock(); if (e.key === 'Escape') { setShowQuickFlock(false); setQuickFlockName(''); } }}
              autoFocus
            />
            <Button
              size="sm"
              className="h-7 text-[10px] rounded-lg px-3"
              disabled={!quickFlockName.trim() || createFlockMutation.isPending}
              onClick={handleQuickCreateFlock}
            >
              {createFlockMutation.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Skapa'}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0 rounded-lg text-muted-foreground"
              onClick={() => { setShowQuickFlock(false); setQuickFlockName(''); }}
            >
              ✕
            </Button>
          </div>
        )}
      </div>

      {/* Flocks section */}
      {(flocks).length > 0 && !selectedFlock && (
        <div className="space-y-2">
          <h2 className="data-label">Flockar</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 stagger-children">
            {(flocks).map((flock) => {
              const flockHens = filteredHens.filter((h) => h.flock_id === flock.id);

              return (
                <Card
                  key={flock.id}
                  className="border-border/50 shadow-sm card-hover cursor-pointer group"
                  onClick={() => {
                    setSelectedFlock(flock.id);
                    writeActiveFlockId(user?.id, flock.id);
                  }}
                >
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-primary/8 flex items-center justify-center shrink-0 text-xl">
                          🐔
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-serif text-sm text-foreground truncate">{flock.name}</h3>
                          <p className="text-[11px] text-muted-foreground">
                            {flockHens.length} {flockHens.length === 1 ? 'fågel' : 'fåglar'}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-muted-foreground/50 group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0" />
                    </div>
                    {flock.description && (
                      <p className="text-[10px] text-muted-foreground/70 mt-2 pl-[52px] truncate">{flock.description}</p>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected flock header */}
      {selectedFlock && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <Button variant="ghost" size="sm" className="rounded-xl text-xs gap-1 text-muted-foreground" onClick={() => setSelectedFlock(null)}>
              ← Alla
            </Button>
            <Badge variant="secondary" className="rounded-lg text-[10px]">
              {displayHens.length} {displayHens.length === 1 ? 'medlem' : 'medlemmar'}
            </Badge>
            <Button
              variant="ghost"
              size="sm"
              className="rounded-xl text-xs text-destructive/70 hover:text-destructive hover:bg-destructive/8 ml-auto"
              onClick={() => {
                if (confirm('Ta bort denna flock? Fåglarna behålls.')) {
                  // hens.flock_id is ON DELETE SET NULL, so members (also inactive ones) are unassigned by the database.
                  deleteFlockMutation.mutate(selectedFlock);
                }
              }}
            >
              <Trash2 className="h-3.5 w-3.5 mr-1" />
              Ta bort flock
            </Button>
          </div>

          {/* Quick-assign unassigned hens to this flock */}
          {(() => {
            const otherHens = filteredHens.filter((h) => h.flock_id !== selectedFlock);
            if (!otherHens.length) return null;
            return (
              <Card className="border-dashed border-primary/30 bg-primary/4">
                <CardContent className="p-3">
                  <p className="text-[11px] font-medium text-foreground mb-2 flex items-center gap-1.5">
                    <Plus className="h-3.5 w-3.5 text-primary" />
                    Lägg till i flocken
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <select aria-label="Välj fågel att lägga till" value={otherHens.some(h => h.id === assignHen) ? assignHen : ''} onChange={e => setAssignHen(e.target.value)}
                      className="min-w-0 max-w-full rounded-lg border bg-background p-2 text-sm">
                      <option value="">Välj fågel…</option>
                      {otherHens.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}
                    </select>
                    <Button size="sm" disabled={!otherHens.some(h => h.id === assignHen) || updateHenMutation.isPending}
                      onClick={() => updateHenMutation.mutate({ id: assignHen, data: { flock_id: selectedFlock } }, { onSuccess: () => setAssignHen('') })}>Lägg till i flocken</Button>
                  </div>
                </CardContent>
              </Card>
            );
          })()}
        </div>
      )}

      {/* Tabs */}
      {!selectedFlock && (
        <>
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="w-full h-auto rounded-xl grid grid-cols-2 sm:grid-cols-4 [&>button]:min-h-10">
              <TabsTrigger value="alla" className="rounded-lg text-xs">Alla ({filteredHens.length})</TabsTrigger>
              <TabsTrigger value="utan" className="rounded-lg text-xs">Utan flock ({filteredHens.filter((h) => !h.flock_id).length})</TabsTrigger>
              <TabsTrigger value="unghons" className="rounded-lg text-xs">{mixed ? 'Unga honor' : 'Unghöns'} ({pullets.length})</TabsTrigger>
              <TabsTrigger value="tuppar" className="rounded-lg text-xs">{mixed ? 'Hanar' : 'Tuppar'} ({roosters.length})</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex items-center gap-2">
            <Checkbox id="show-inactive" checked={showInactive} onCheckedChange={(checked) => setShowInactive(checked === true)} />
            <label htmlFor="show-inactive" className="text-sm text-muted-foreground cursor-pointer">Visa inaktiva (sålda/avlidna)</label>
          </div>
        </>
      )}

      {(hens.length > 12 || henSearch) && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input type="search" value={henSearch} onChange={(e) => { setHenSearch(e.target.value); setVisibleHenCount(HEN_PAGE_SIZE); }} placeholder="Sök på namn, art, ras eller färg" aria-label="Sök bland hönorna" className="rounded-xl pl-9" />
        </div>
      )}

      <MoveBirds birds={matchingHens} flocks={flocks} />

      {/* Hen/Rooster cards */}
      <div className="flock-hen-list grid grid-cols-1 gap-3 sm:grid-cols-2">
        {shownHens.map((hen) => (
          <Card key={hen.id} className="flock-hen-card relative isolate min-w-0 border-border/60 shadow-sm">
            <CardContent className="space-y-3 p-4">
              <div className="flex items-start gap-2">
                <Link
                  to={`/app/hens/${hen.id}`}
                  aria-label={`Öppna profilen för ${hen.name}`}
                  className="group flex min-w-0 flex-1 items-center gap-3 rounded-md after:absolute after:inset-0 after:z-0 after:rounded-[inherit] after:content-[''] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <HenAvatar henId={hen.id} henType={hen.hen_type} imageUrl={hen.image_url} size="lg" className="flock-hen-portrait" />
                  <div className="min-w-0 space-y-1">
                    <h3 className="font-serif text-xl leading-tight text-foreground [overflow-wrap:anywhere] group-hover:underline group-focus-visible:underline">
                      {hen.name}
                    </h3>
                    {(hen.breed || (hen.species && hen.species !== 'chicken')) && (
                      <p className="text-sm leading-snug text-muted-foreground [overflow-wrap:anywhere]">
                        {[hen.species && hen.species !== 'chicken' && speciesLabel(hen.species), hen.breed].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    {(isRooster(hen) || isPullet(hen) || hen.hen_type === 'chick' || !hen.is_active) && (
                      <div className="flex flex-wrap gap-1.5 text-xs text-muted-foreground">
                        {hen.hen_type !== 'hen' && <span>{stageLabel(hen.hen_type, hen.species)}</span>}
                        {!hen.is_active && <span>Inaktiv</span>}
                      </div>
                    )}
                  </div>
                </Link>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="relative z-10 h-11 w-11 shrink-0 text-muted-foreground" aria-label={`Åtgärder för ${hen.name}`}>
                      <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" collisionPadding={8} className="max-w-[var(--radix-dropdown-menu-content-available-width)]">
                    {hen.hen_type !== 'chick' && !isPullet(hen) && !isRooster(hen) && (
                      <DropdownMenuItem
                        className="min-h-11"
                        disabled={updateHenMutation.isPending}
                        onSelect={() => {
                          if (confirm(`Markera ${hen.name} som ${stageLabel('pullet', hen.species).toLowerCase()} igen? Hon räknas då inte med i värp-statistiken förrän du markerar henne som värpande på nytt.`)) {
                            updateHenMutation.mutate({ id: hen.id, data: { hen_type: 'pullet' } });
                          }
                        }}
                      >
                        Markera som {stageLabel('pullet', hen.species).toLowerCase()} igen
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      className="min-h-11 text-destructive focus:text-destructive"
                      disabled={deleteHenMutation.isPending}
                      onSelect={() => {
                        if (confirm(`Ta bort ${hen.name}?`)) deleteHenMutation.mutate(hen.id);
                      }}
                    >
                      <span className="[overflow-wrap:anywhere]">Ta bort {hen.name}</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              <select
                aria-label={`Flock för ${hen.name}`}
                className="relative z-10 min-h-11 w-full min-w-0 rounded-lg border border-border/60 bg-background px-3 text-base sm:text-sm"
                value={hen.flock_id || 'none'}
                disabled={updateHenMutation.isPending}
                onChange={(event) => {
                  const v = event.target.value;
                  const destination = flocks.find(f => f.id === v)?.name;
                  const prompt = destination ? `Flytta ${hen.name} till ${destination}?` : `Ta bort ${hen.name} ur flocken?`;
                  if (!window.confirm(prompt)) return;
                  updateHenMutation.mutate({ id: hen.id, data: { flock_id: v === 'none' ? null : v } });
                }}
              >
                <option value="none">Ingen flock</option>
                {flocks.filter(f => f.user_id === hen.user_id || f.id === hen.flock_id)
                  .map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>

              {(hen.shell_color || hen.color || hen.birth_date) && (
                <dl className="flex flex-wrap gap-x-5 gap-y-2 border-t border-border/50 pt-3 text-sm leading-snug">
                  {hen.shell_color && (
                    <div>
                      <dt className="text-xs text-muted-foreground">Äggfärg</dt>
                      <dd className="mt-1 flex items-center gap-1.5"><ShellEgg shade={hen.shell_color} size={17} />{shellColorLabel(hen.shell_color)}</dd>
                    </div>
                  )}
                  {hen.color && (
                    <div className="min-w-0">
                      <dt className="text-xs text-muted-foreground">Fjäderfärg</dt>
                      <dd className="mt-1 [overflow-wrap:anywhere]">{hen.color}</dd>
                    </div>
                  )}
                  {hen.birth_date && (
                    <div>
                      <dt className="text-xs text-muted-foreground">Född</dt>
                      <dd className="mt-1"><time dateTime={hen.birth_date}>{new Date(hen.birth_date).toLocaleDateString('sv-SE', { timeZone: 'UTC' })}</time></dd>
                    </div>
                  )}
                </dl>
              )}

              {hen.notes && <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{hen.notes}</p>}

              {hen.hen_type === 'chick' && (
                <div className="flex flex-wrap gap-2" role="group" aria-label={`Ändra typ för ${hen.name}`}>
                  {['pullet', 'rooster'].map(type => (
                    <Button
                      key={type}
                      size="sm"
                      variant="outline"
                      className="relative z-10 min-h-11"
                      disabled={updateHenMutation.isPending}
                      onClick={() => updateHenMutation.mutate({ id: hen.id, data: { hen_type: type } })}
                    >
                      {stageLabel(type, hen.species)}
                    </Button>
                  ))}
                </div>
              )}
              {isPullet(hen) && (
                <div className="space-y-2 border-t border-border/50 pt-3">
                  {(!hen.species || hen.species === 'chicken') && isPulletReadyToLay(hen) && (
                    <p className="text-sm leading-snug text-muted-foreground [overflow-wrap:anywhere]">{hen.name} har fyllt 18 veckor. Har hon börjat värpa?</p>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    className="relative z-10 min-h-11 w-full rounded-lg"
                    disabled={updateHenMutation.isPending}
                    onClick={() => updateHenMutation.mutate({ id: hen.id, data: { hen_type: 'hen' } })}
                  >
                    Markera som värpande
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {matchingHens.length > shownHens.length && (
        <div className="flex flex-col items-center gap-1">
          <Button variant="outline" className="rounded-xl" onClick={() => setVisibleHenCount((n) => n + HEN_PAGE_SIZE)}>
            Visa fler ({matchingHens.length - shownHens.length} kvar)
          </Button>
          <p className="text-[11px] text-muted-foreground">Visar {shownHens.length} av {matchingHens.length}</p>
        </div>
      )}

      {henSearchTerm && matchingHens.length === 0 && (
        <p className="text-center text-sm text-muted-foreground">{mixed ? 'Ingen fågel' : 'Ingen höna'} matchar ”{henSearch.trim()}”.</p>
      )}

      {/* Empty state */}
      {displayHens.length === 0 && !henSearchTerm && (
        <Card className="border-border/50 shadow-sm">
          <CardContent className="p-10 text-center">
            <div className="w-14 h-14 rounded-2xl bg-muted/40 flex items-center justify-center mx-auto mb-3">
              <Feather className="h-7 w-7 text-muted-foreground/30" />
            </div>
            <p className="text-muted-foreground text-sm font-medium mb-1">
              {selectedFlock ? 'Inga medlemmar i denna flock' : 'Inga hönor eller tuppar ännu'}
            </p>
            <p className="text-xs text-muted-foreground/60 mb-4">
              {selectedFlock ? 'Tilldela hönor och tuppar till denna flock' : 'Lägg till din första höna eller tupp'}
            </p>
            <Button variant="outline" size="sm" className="gap-1.5 rounded-xl" onClick={() => setHenDialogOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Lägg till
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
