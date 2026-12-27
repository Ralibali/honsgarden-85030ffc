import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Scale } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import QueryNotice from '@/components/QueryNotice';
import { useAuth } from '@/hooks/useAuth';
import { toast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import type { Hen } from '@/lib/api';
import { todayInTz } from '@/lib/datetime';
import { selectAll } from '@/lib/selectAll';
import { validWeighing, weightSeries, type Weight } from './birds';
import { useBirdEditPermission } from './useBirdEditPermission';

const grams = (n: number) => n.toLocaleString('sv-SE') + ' g';
type Profile = Pick<Hen, 'id' | 'name' | 'user_id' | 'birth_date' | 'death_date'>;

export default function WeightHistory({ bird }: { bird: Profile }) {
  const { user } = useAuth();
  const permission = useBirdEditPermission(bird.user_id);
  const client = useQueryClient();
  const queryKey = ['hen-weighings', user?.id, bird.user_id, bird.id];
  const weights = useQuery({
    queryKey,
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await selectAll<Weight>(() => supabase.from('hen_weighings')
        .select('weighed_on,grams').eq('hen_id', bird.id).eq('user_id', bird.user_id).order('weighed_on'));
      if (error) throw error;
      return data ?? [];
    },
  });
  const today = todayInTz('Europe/Stockholm');
  const lastDay = bird.death_date && bird.death_date < today ? bird.death_date : today;
  const [day, setDay] = useState(lastDay);
  const [input, setInput] = useState('');
  const series = weightSeries(weights.data ?? []);
  const latest = series[series.length - 1];
  const previous = series[series.length - 2];
  const existing = series.find(row => row.weighed_on === day);
  const valid = validWeighing(input, day, lastDay, bird.birth_date) && Number(input) !== existing?.grams;
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('save_hen_weight', {
        p_hen: bird.id, p_day: day, p_grams: Number(input), p_previous: existing?.grams ?? null,
      });
      if (error?.code === 'P4001') throw new Error('En annan vägning har sparats. Kontrollera vikten innan du försöker igen.');
      if (error) throw new Error('Vikten kunde inte sparas. Kontrollera anslutning och behörighet.');
    },
    onSuccess: () => {
      setInput('');
      toast({ title: 'Vägningen är sparad' });
    },
    onSettled: () => client.invalidateQueries({ queryKey }),
  });

  if (weights.isLoading) return <QueryNotice loading title="Hämtar vägningar" />;
  if (weights.isError) return <QueryNotice title="Kunde inte läsa vägningarna" onRetry={() => void weights.refetch()} />;

  return (
    <Card>
      <CardContent className="space-y-5 p-4 sm:p-6">
        <h2 className="flex items-center gap-2 font-serif text-lg"><Scale className="h-5 w-5 text-primary" /> Viktkurva</h2>
        {latest && (
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-sm text-muted-foreground">Senast · {latest.weighed_on}</p>
              <p className="text-2xl font-semibold tabular-nums">{grams(latest.grams)}</p>
            </div>
            {previous && <div className="text-sm text-muted-foreground">
              {latest.grams > previous.grams ? '+' : ''}{grams(latest.grams - previous.grams)} sedan {previous.weighed_on}
            </div>}
          </div>
        )}
        {series.length >= 2 ? (
          <figure className="text-xs text-muted-foreground">
            <span>{grams(Math.max(...series.map(entry => entry.grams)))}</span>
            <svg viewBox="0 0 300 117" className="w-full text-primary" aria-label={'Viktutveckling för ' + bird.name + ' i gram, alla värden finns i tabellen'} role="img">
              {[8, 60, 112].map(y => <path key={y} d={'M8 ' + y + ' h284'} stroke="currentColor" opacity=".16" />)}
              <polyline points={series.map(point => point.x + ',' + point.y).join(' ')}
                fill="none" stroke="currentColor" strokeLinejoin="round" strokeWidth="2" />
              {series.map(point => <circle key={point.weighed_on} cx={point.x} cy={point.y} r="3" fill="currentColor">
                <title>{point.weighed_on} · {grams(point.grams)}</title>
              </circle>)}
            </svg>
            <figcaption className="flex justify-between"><span>{series[0].weighed_on}</span><span>{latest.weighed_on}</span></figcaption>
          </figure>
        ) : <p className="text-sm text-muted-foreground">{latest ? 'Kurvan visas efter nästa vägning.' : 'Inga vägningar ännu.'}</p>}

        {permission.isError && <QueryNotice title="Behörigheten kunde inte kontrolleras" onRetry={() => void permission.refetch()} />}
        {permission.data && (
          <form onSubmit={event => { event.preventDefault(); if (valid && !save.isPending) save.mutate(); }} className="space-y-3">
            <fieldset disabled={save.isPending} className="grid min-w-0 gap-3 sm:grid-cols-2">
              <label className="min-w-0 text-sm font-medium">Vägdatum
                <Input className="mt-1 min-w-0" type="date" min={bird.birth_date || undefined} max={lastDay} required
                  value={day} onChange={e => { setDay(e.target.value); save.reset(); }} />
              </label>
              <label className="min-w-0 text-sm font-medium">Vikt i gram
                <Input className="mt-1" type="number" inputMode="numeric" min={1} max={100000} step={1} required
                  value={input} onChange={e => { setInput(e.target.value); save.reset(); }} />
              </label>
            </fieldset>
            {existing && <p className="text-sm text-muted-foreground">Registrerad vikt {day} · {grams(existing.grams)}</p>}
            {save.isError && <p role="alert" className="text-sm text-destructive">{save.error.message}</p>}
            <Button className="w-full" disabled={save.isPending || !valid}>
              {save.isPending ? 'Sparar…' : existing ? 'Ersätt ' + grams(existing.grams) : 'Spara vägning'}
            </Button>
          </form>
        )}
        {latest && (
          <details>
            <summary className="cursor-pointer text-sm font-medium">Alla vägningar ({series.length})</summary>
            <table className="mt-2 w-full text-sm tabular-nums">
              <thead><tr><th className="py-2 text-left">Datum</th><th className="text-right">Vikt</th></tr></thead>
              <tbody>{series.slice().reverse().map(row => (
                <tr key={row.weighed_on} className="border-t"><td className="py-2">{row.weighed_on}</td><td className="text-right">{grams(row.grams)}</td></tr>
              ))}</tbody>
            </table>
          </details>
        )}
      </CardContent>
    </Card>
  );
}
