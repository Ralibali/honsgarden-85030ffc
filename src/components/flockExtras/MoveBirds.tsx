import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ListChecks } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { toast } from '@/hooks/use-toast';
import { MAX_HEN_BATCH } from '@/lib/henBatch';
import { useBirdEditPermission } from './useBirdEditPermission';
import { eligibleForMove, type Bird, type Group } from './birds';

export default function MoveBirds({ birds, flocks }: { birds: Bird[]; flocks: Group[] }) {
  const [open, setOpen] = useState(false);
  const [targetId, setTargetId] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const [filter, setFilter] = useState('');
  const [review, setReview] = useState(false);
  const client = useQueryClient();
  const target = flocks.find(flock => flock.id === targetId);
  const permission = useBirdEditPermission(target?.user_id);
  const available = target ? eligibleForMove(birds, target) : [];
  const visible = available.filter(bird => bird.name.toLocaleLowerCase('sv-SE').includes(filter.trim().toLocaleLowerCase('sv-SE')));
  const selected = available.filter(bird => chosen.includes(bird.id));
  const stale = chosen.length !== selected.length;
  const listed = review ? selected : visible;
  const flockName = new Map(flocks.map(flock => [flock.id, flock.name]));

  function reset() {
    setReview(false);
    setFilter('');
    setChosen([]);
  }

  const move = useMutation({
    mutationFn: async () => {
      if (!target || !permission.data || !chosen.length || stale || !review) throw new Error();
      const { supabase } = await import('@/integrations/supabase/client');
      const { data, error } = await supabase.rpc('move_flock_birds', { p_target: target.id, p_birds: chosen });
      if (error || data !== chosen.length) throw new Error();
      return data;
    },
    onSuccess: count => {
      toast({ title: count + (count === 1 ? ' fågel flyttad' : ' fåglar flyttade') + ' till ' + target?.name });
      setOpen(false);
      setTargetId('');
      reset();
    },
    onSettled: async () => {
      await Promise.all(['hens', 'hen-profile', 'flocks'].map(key => client.invalidateQueries({ queryKey: [key] })));
    },
  });
  if (!flocks.length || !birds.some(bird => bird.is_active)) return null;

  return (
    <Dialog open={open} onOpenChange={next => {
      if (move.isPending) return;
      reset();
      move.reset();
      setTargetId('');
      setOpen(next);
    }}>
      <DialogTrigger asChild>
        <Button variant="outline" className="min-h-11 rounded-xl gap-2"><ListChecks className="size-4" /> Flytta flera</Button>
      </DialogTrigger>
      <DialogContent className="rounded-2xl">
        <DialogHeader>
          <DialogTitle>{review ? 'Bekräfta flytt' : 'Flytta till en flock'}</DialogTitle>
          <DialogDescription>
            {review ? 'Profiler, bilder och vägningar följer med.' : 'Välj aktiva fåglar som har samma ägare som flocken.'}
          </DialogDescription>
        </DialogHeader>
        {!review && (
          <label className="min-w-0 text-sm font-medium">Ny flock
            <select className="mt-1 block w-full min-h-11 rounded-xl border bg-background px-3 text-base" value={targetId}
              onChange={event => { setTargetId(event.target.value); reset(); move.reset(); }}>
              <option value="">Välj flock</option>
              {flocks.map(flock => <option value={flock.id} key={flock.id}>{flock.name}</option>)}
            </select>
          </label>
        )}
        {target && permission.isLoading && <p role="status">Kontrollerar behörighet…</p>}
        {target && permission.isError && <p role="alert">Kunde inte kontrollera behörigheten.</p>}
        {target && permission.data === false && <p role="status">Du har läsrättighet i den flocken.</p>}
        {target && permission.data && (
          <>
            {!review && available.length > 10 && (
              <Input type="search" aria-label="Sök på fågelns namn" placeholder="Sök på namn" value={filter} onChange={e => setFilter(e.target.value)} />
            )}
            {review && <p className="font-semibold break-words">Till {target.name} · {chosen.length} valda</p>}
            {listed.length ? (
              <ul className="max-h-[34dvh] divide-y overflow-y-auto rounded-xl border">
                {listed.map(bird => (
                  <li key={bird.id}>
                    <label className="flex items-center gap-3 px-3 py-2 text-sm min-h-12">
                      {!review && (
                        <input type="checkbox" className="size-5 shrink-0 accent-primary"
                          checked={chosen.includes(bird.id)}
                          disabled={chosen.length >= MAX_HEN_BATCH && !chosen.includes(bird.id)}
                          onChange={event => {
                            const checked = event.target.checked;
                            setChosen(ids => checked ? [...ids, bird.id] : ids.filter(id => id !== bird.id));
                          }} />
                      )}
                      <span className="min-w-0 break-words">{bird.name}
                        <span className="block text-xs text-muted-foreground">{flockName.get(bird.flock_id) || 'Utan flock'}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm">{filter ? 'Inga träffar.' : 'Inga fler fåglar kan flyttas till den flocken.'}</p>}
            {stale && <p role="alert">Urvalet har ändrats. Välj fåglarna igen.</p>}
            {move.isError && <p role="alert">Kunde inte bekräfta flytten. Kontrollera flocken och försök igen.</p>}
            {chosen.length === MAX_HEN_BATCH && <p role="status">Du kan flytta högst {MAX_HEN_BATCH} fåglar åt gången.</p>}
            <div className="flex flex-wrap gap-2">
              {(review || stale) && (
                <Button variant="outline" disabled={move.isPending} onClick={() => { move.reset(); setReview(false); if (stale) reset(); }}>
                  Ändra urval
                </Button>
              )}
              <Button className="flex-1" disabled={move.isPending || !chosen.length || stale}
                onClick={() => review ? move.mutate() : setReview(true)}>
                {review ? (move.isPending ? 'Flyttar…' : 'Flytta nu') : 'Granska urval (' + chosen.length + ')'}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
