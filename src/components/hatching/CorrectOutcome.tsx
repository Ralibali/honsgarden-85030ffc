import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, controlClass, useFarmAction } from '@/components/farm/Fields';
import { toast } from '@/hooks/use-toast';
import { api } from '@/lib/api';
import { todayInTz } from '@/lib/datetime';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';

type Outcome = Pick<
  Tables<'hatchings'>,
  | 'id'
  | 'user_id'
  | 'notes'
  | 'start_date'
  | 'egg_count'
  | 'hatched_count'
  | 'outcome_date'
  | 'outcome_session_id'
>;

export default function CorrectOutcome({ batch }: { batch: Outcome }) {
  // The result the editor saw. The database compares it before anything is changed.
  const [original, setOriginal] = useState<Outcome | null>(null);
  return (
    <>
      <Button type="button" variant="link" className="px-0" onClick={() => setOriginal(batch)}>
        <Pencil aria-hidden /> Ändra resultat
      </Button>
      {original && <CorrectionDialog batch={original} close={() => setOriginal(null)} />}
    </>
  );
}

const profiles = (n: number) => n + (n === 1 ? ' profil' : ' profiler');

function CorrectionDialog({ batch, close }: { batch: Outcome; close: () => void }) {
  const [count, setCount] = useState(String(batch.hatched_count));
  const [day, setDay] = useState(batch.outcome_date);
  const [choice, setChoice] = useState<boolean | null>(null);
  const [reopening, setReopening] = useState(false);
  const action = useFarmAction();
  const qc = useQueryClient();
  const birds = useQuery({
    queryKey: ['hens'],
    queryFn: api.getHens,
    enabled: !!batch.outcome_session_id,
  });
  const chicks = (birds.data ?? []).filter(
    (b) => b.user_id === batch.user_id && b.hatch_session_id === batch.outcome_session_id
  ).length;
  const hatched = Number(count);
  const valid = count !== '' && Number.isInteger(hatched) && hatched >= 0 && hatched <= batch.egg_count;
  const added = valid && batch.outcome_session_id ? Math.max(0, hatched - batch.hatched_count) : 0;
  const surplus = valid && hatched < batch.hatched_count ? Math.max(0, chicks - hatched) : 0;
  // As last time: chicks without profiles were a choice, unless there were no chicks.
  const addBirds = choice ?? (chicks > 0 || batch.hatched_count === 0);
  const seen = { p_id: batch.id, p_previous_count: batch.hatched_count, p_previous_day: batch.outcome_date };
  function perform(change: () => PromiseLike<{ error: unknown }>, done: string) {
    void action.perform(async () => {
      const { error } = await change();
      // Also after a refusal: someone else may have changed the batch.
      await qc.invalidateQueries();
      if (error) throw error;
      toast({ title: done });
      close();
      return '';
    });
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !action.pending) close();
      }}
    >
      <DialogContent className="min-w-0 grid-cols-1 rounded-2xl p-4 sm:p-6">
        <DialogHeader className="pr-10 text-left">
          <DialogTitle className="font-serif text-xl">Ändra resultat</DialogTitle>
          <DialogDescription className="break-words">
            {batch.notes || 'Kull ' + batch.start_date}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            perform(
              () =>
                supabase.rpc('correct_hatch_outcome', {
                  ...seen,
                  p_count: hatched,
                  p_day: day,
                  p_add_birds: added > 0 && addBirds,
                }),
              'Resultatet är ändrat'
            );
          }}
        >
          <fieldset disabled={action.pending} className="grid min-w-0 gap-3">
            <Field title="Antal kläckta">
              <input
                className={controlClass}
                type="number"
                inputMode="numeric"
                min={0}
                max={batch.egg_count}
                required
                value={count}
                onChange={(event) => setCount(event.target.value)}
              />
            </Field>
            <Field title="Resultatdatum">
              <input
                className={controlClass}
                type="date"
                min={batch.start_date}
                max={todayInTz('Europe/Stockholm')}
                required
                value={day}
                onChange={(event) => setDay(event.target.value)}
              />
            </Field>
            {added > 0 && (
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={addBirds}
                  onChange={(event) => setChoice(event.target.checked)}
                />
                Lägg till {profiles(added)}
              </label>
            )}
            {surplus > 0 && <p className="text-sm">{profiles(surplus)} utan egna uppgifter tas bort.</p>}
            {birds.isError && (
              <p role="alert" className="text-sm">
                Kunde inte hämta individer.
              </p>
            )}
            {action.message && (
              <p role="alert" className="text-sm text-destructive">
                {action.message}
              </p>
            )}
            <Button
              type="submit"
              className="min-h-11"
              disabled={
                !valid ||
                (!!batch.outcome_session_id && birds.isPending) ||
                (hatched === batch.hatched_count && day === batch.outcome_date)
              }
            >
              {action.pending && <Loader2 className="animate-spin" />}Spara
            </Button>
            {batch.outcome_session_id &&
              (reopening ? (
                <div className="grid gap-2 rounded-xl border p-3 text-sm">
                  <p>
                    Resultatet {chicks > 0 && 'och ' + profiles(chicks) + ' '}tas bort. Äggkartan går att
                    ändra igen.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="destructive"
                      className="min-h-11"
                      onClick={() =>
                        perform(() => supabase.rpc('reopen_hatch', seen), 'Ruvningen är öppen igen')
                      }
                    >
                      Ta bort resultatet
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      className="min-h-11"
                      onClick={() => setReopening(false)}
                    >
                      Behåll
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11"
                  disabled={birds.isPending}
                  onClick={() => setReopening(true)}
                >
                  Öppna ruvningen igen
                </Button>
              ))}
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  );
}
