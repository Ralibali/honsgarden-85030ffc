import { selectAll } from '@/lib/selectAll';
import { getFarmUserIds } from '@/lib/farmScope';
import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/hooks/use-toast';
import { Loader2, Search, X } from 'lucide-react';

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  henId: string;
  species: string;
  currentMotherId: string | null;
  currentFatherId: string | null;
  currentMotherName?: string | null;
  currentFatherName?: string | null;
  henBirthDate: string | null;
}

export default function SetParentsDialog({ open, onOpenChange, henId, species, currentMotherId, currentFatherId, currentMotherName, currentFatherName, henBirthDate }: Props) {
  const qc = useQueryClient();
  const [motherId, setMotherId] = useState<string | null>(currentMotherId);
  const [fatherId, setFatherId] = useState<string | null>(currentFatherId);
  const [motherName, setMotherName] = useState<string>(currentMotherName ?? '');
  const [fatherName, setFatherName] = useState<string>(currentFatherName ?? '');
  const [motherSearch, setMotherSearch] = useState('');
  const [fatherSearch, setFatherSearch] = useState('');

  React.useEffect(() => {
    setMotherSearch('');
    setFatherSearch('');
    setMotherId(currentMotherId);
    setFatherId(currentFatherId);
    setMotherName(currentMotherName ?? '');
    setFatherName(currentFatherName ?? '');
  }, [currentMotherId, currentFatherId, currentMotherName, currentFatherName, open]);

  const { data: candidates = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['hens-parent-candidates', henId, species],
    queryFn: async () => {
      const owners = await getFarmUserIds();
      const { data, error } = await selectAll(() => supabase
        .from('hens')
        .select('id, name, breed, hen_type, species, birth_date')
        .in('user_id', owners).eq('species', species).in('hen_type', ['hen', 'rooster'])
        .neq('id', henId).order('name').order('id'));
      if (error) throw error;
      return (data ?? []).filter(bird => bird.species === species && bird.id !== henId);
    },
    enabled: open,
    staleTime: 0,
  });

  // Keep the selected parent visible even when the previous search no longer matches.
  const mothers = useMemo(
    () => candidates.filter(h => h.hen_type === 'hen' && (h.id === motherId || h.name.toLowerCase().includes(motherSearch.toLowerCase()))),
    [candidates, motherId, motherSearch],
  );
  const fathers = useMemo(
    () => candidates.filter(h => h.hen_type === 'rooster' && (h.id === fatherId || h.name.toLowerCase().includes(fatherSearch.toLowerCase()))),
    [candidates, fatherId, fatherSearch],
  );
  const invalid = (motherId && !mothers.some(h => h.id === motherId)) ||
    (fatherId && !fathers.some(h => h.id === fatherId));

  const save = useMutation({
    mutationFn: async () => {
      if (invalid) throw new Error('Ta bort kopplingar som inte längre kan användas.');
      if (henBirthDate) {
        for (const pid of [motherId, fatherId]) {
          if (!pid) continue;
          const parent = candidates.find(c => c.id === pid);
          if (parent?.birth_date && parent.birth_date >= henBirthDate) {
            throw new Error(`${parent.name} kan inte vara förälder – är inte äldre än hönan.`);
          }
        }
      }
      if (motherId && motherId === fatherId) {
        throw new Error('Mor och far kan inte vara samma individ.');
      }
      const { data, error } = await supabase
        .from('hens')
        .update({
          mother_id: motherId,
          father_id: fatherId,
          mother_name: motherId ? null : (motherName.trim() || null),
          father_name: fatherId ? null : (fatherName.trim() || null),
        })
        .eq('id', henId).select('id').single();
      if (error?.code === 'P4003') throw new Error('Den fågeln är redan en avkomma i stamtavlan. Välj en annan förälder.');
      if (error || data?.id !== henId) throw new Error('Kontrollera kopplingarna och din behörighet.');
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hen-profile', henId] });
      qc.invalidateQueries({ queryKey: ['hen-ancestors'] });
      qc.invalidateQueries({ queryKey: ['breeding-values'] });
      qc.invalidateQueries({ queryKey: ['hens'] });
      toast({ title: 'Föräldrar uppdaterade 🌳' });
      onOpenChange(false);
    },
    onError: (e: Error) => toast({ title: 'Kunde inte spara', description: e?.message ?? '', variant: 'destructive' }),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-serif">Sätt föräldrar</DialogTitle>
          <DialogDescription className="text-xs">
            Välj från din egen flock – eller skriv in namnet som fritext om föräldern inte finns hos dig.
          </DialogDescription>
        </DialogHeader>

        {isLoading ? <p role="status">Hämtar möjliga föräldrar…</p> : isError ? (
          <div role="alert">Kunde inte läsa föräldrarna. <Button variant="link" onClick={() => void refetch()}>Försök igen</Button></div>
        ) : <div className="space-y-5">
          <ParentPicker
            label="Mor"
            placeholder="Sök bland honor"
            search={motherSearch}
            setSearch={setMotherSearch}
            list={mothers}
            selectedId={motherId}
            onSelect={setMotherId}
            emptyText="Inga honor matchar."
            freeText={motherName}
            setFreeText={setMotherName}
            freeTextPlaceholder="…eller skriv namn på modern (fritext)"
          />
          <ParentPicker
            label="Far"
            placeholder="Sök bland hanar"
            search={fatherSearch}
            setSearch={setFatherSearch}
            list={fathers}
            selectedId={fatherId}
            onSelect={setFatherId}
            emptyText="Inga hanar matchar."
            freeText={fatherName}
            setFreeText={setFatherName}
            freeTextPlaceholder="…eller skriv namn på fadern (fritext)"
          />

          <div className="flex gap-2 pt-2 border-t border-border/40">
            <Button className="flex-1 rounded-xl h-10" onClick={() => save.mutate()} disabled={save.isPending || !!invalid}>
              {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Spara'}
            </Button>
            <Button variant="outline" className="rounded-xl h-10" onClick={() => onOpenChange(false)}>
              Avbryt
            </Button>
          </div>
        </div>}
      </DialogContent>
    </Dialog>
  );
}

interface PickerProps {
  label: string;
  placeholder: string;
  search: string;
  setSearch: (value: string) => void;
  list: { id: string; name: string; breed: string | null }[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  emptyText: string;
  freeText: string;
  setFreeText: (value: string) => void;
  freeTextPlaceholder: string;
}

function ParentPicker({ label, placeholder, search, setSearch, list, selectedId, onSelect, emptyText, freeText, setFreeText, freeTextPlaceholder }: PickerProps) {
  const selected = list.find(h => h.id === selectedId);
  return (
    <div className="space-y-2">
      <Label className="text-xs">{label}</Label>
      {selectedId ? (
        <div className="flex items-center justify-between p-2.5 rounded-xl bg-primary/5 border border-primary/20">
          <div className="text-sm">
            <span className="font-medium">{selected?.name ?? 'Tidigare koppling är inte giltig. Ta bort den för att fortsätta.'}</span>
            {selected?.breed && <span className="text-xs text-muted-foreground ml-2">{selected.breed}</span>}
          </div>
          <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label={'Ta bort ' + label.toLowerCase()}
            onClick={() => { onSelect(null); setSearch(''); setFreeText(''); }}>
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      ) : (
        <>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              className="rounded-xl pl-9 h-9"
              placeholder={placeholder}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="max-h-40 overflow-y-auto rounded-xl border border-border/40 divide-y divide-border/30">
            {list.length === 0 ? (
              <p className="text-xs text-muted-foreground p-3 text-center">{emptyText}</p>
            ) : (
              list.slice(0, 30).map(h => (
                <button
                  key={h.id}
                  className="w-full text-left px-3 py-2 hover:bg-muted/40 text-sm flex items-center justify-between"
                  onClick={() => onSelect(h.id)}
                >
                  <span>{h.name}</span>
                  {h.breed && <span className="text-[10px] text-muted-foreground">{h.breed}</span>}
                </button>
              ))
            )}
          </div>
          {setFreeText && (
            <Input
              className="rounded-xl h-9 text-sm"
              placeholder={freeTextPlaceholder}
              value={freeText}
              onChange={(e) => setFreeText(e.target.value)}
            />
          )}
        </>
      )}
    </div>
  );
}
