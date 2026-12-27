import { getPairsForHatch } from '@/components/breeding/useBreedingData';
import { removeHatchPhotos } from '@/lib/hatchPhotos';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Egg, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';
import { api } from '@/lib/api';
import type { Tables } from '@/integrations/supabase/types';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import AffiliateProductStrip from '@/components/affiliate/AffiliateProductStrip';
import HatchOutcome from '@/components/hen/HatchOutcome';
import HatchJournal from '@/components/hatching/HatchJournal';
import BatchReport from '@/components/hatching/BatchReport';
import CorrectOutcome from '@/components/hatching/CorrectOutcome';
import { Field, controlClass } from '@/components/farm/Fields';
import { hatchSpecies, isSpecies, speciesKeys, type Species } from '@/lib/hatchSpecies';
import { hatchSummary, hatchTimeline } from '@/lib/hatchTimeline';
import { discardToolDraft, readToolDraft, type ToolDraft } from '@/lib/tools/resultDraft';
import { formatSvDate } from '@/lib/tools/hatchCalculator';
import { todayInTz } from '@/lib/datetime';

type Batch = Tables<'hatchings'>;
type Draft = Extract<ToolDraft, { kind: 'hatching' }>;

const natural = 'Naturlig ruvning';
const machine = 'Kläckmaskin';

function BatchForm({
  owner,
  plus,
  draft,
  batch,
  close,
}: {
  owner: string;
  plus: boolean;
  draft?: Draft;
  batch?: Batch;
  close: () => void;
}) {
  const client = useQueryClient();
  // The version the editor saw. A refetch behind the form must not hide someone else's change.
  const [original] = useState(batch);
  const [species, setSpecies] = useState<Species>(
    isSpecies(original?.species) ? original.species : draft?.species ?? 'chicken'
  );
  const [date, setDate] = useState(original?.start_date ?? draft?.startDate ?? todayInTz('Europe/Stockholm'));
  const [pair, setPair] = useState(original?.breeding_pair_id ?? '');
  const [method, setMethod] = useState(
    original?.incubator_type === natural ? 'natural' : original && !original.incubator_type ? '' : 'machine'
  );
  const sameDates = original?.start_date === date && original.species === species;
  const preview = hatchTimeline(
    { start_date: date, species, expected_hatch_date: sameDates ? original.expected_hatch_date : null },
    todayInTz('Europe/Stockholm')
  );
  const pairs = useQuery({
    queryKey: ['breeding_pairs', 'for-hatch', owner],
    enabled: plus,
    queryFn: () => getPairsForHatch(owner),
  });
  const save = useMutation({
    mutationFn: async (form: FormData) => {
      const field = (key: string) => String(form.get(key) ?? '').trim();
      const count = Number(field('count'));
      if (!preview || !Number.isInteger(count) || count < 1 || count > 1000)
        throw new Error('Kontrollera startdatum och antal ägg.');
      const values = {
        start_date: date,
        species,
        egg_count: count,
        breed: field('breed') || null,
        notes: field('name') || null,
        incubator_type:
          method === 'natural' ? natural : method === 'machine' ? field('machine') || machine : null,
        breeding_pair_id: pair || null,
      };
      if (original) await api.updateHatching(original, values);
      else await api.createHatching({ ...values, status: 'incubating', expected_hatch_date: preview.first });
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['hatch-access'] });
      toast({ title: original ? 'Kullen är ändrad' : 'Kullen är sparad' });
      close();
    },
    // Also after a refusal: someone else may have changed the batch.
    onSettled: () => void client.invalidateQueries({ queryKey: ['hatchings'] }),
  });
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !save.isPending) close();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{original ? 'Ändra kull' : 'Ny kull'}</DialogTitle>
          <DialogDescription>
            Startdagen är dag 0.
            {!original && ' Du kan följa din första kull även när provperioden är slut.'}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!save.isPending) save.mutate(new FormData(event.currentTarget));
          }}
        >
          <Field title="Kullens namn">
            <input
              className={controlClass}
              name="name"
              maxLength={Math.max(80, original?.notes?.length ?? 0)}
              defaultValue={original?.notes ?? ''}
              placeholder="T.ex. Vårkullen"
            />
          </Field>
          <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-3">
            <Field title="Art">
              <select
                className={controlClass}
                value={species}
                onChange={(event) => {
                  setSpecies(event.target.value as Species);
                  setPair('');
                }}
              >
                {speciesKeys.map((key) => (
                  <option key={key} value={key}>
                    {hatchSpecies[key].label}
                  </option>
                ))}
              </select>
            </Field>
            <Field title="Antal ägg">
              <input
                className={controlClass}
                name="count"
                type="number"
                min={1}
                max={1000}
                defaultValue={original?.egg_count}
                required
                inputMode="numeric"
              />
            </Field>
          </div>
          <Field title="Startdatum">
            <input
              className={controlClass}
              type="date"
              required
              min="1900-01-01"
              max="9998-12-31"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </Field>
          {preview && (
            <p aria-live="polite" className="rounded-xl bg-primary/5 p-3 text-sm text-primary">
              Beräknad kläckning <strong>{preview.dates}</strong>
            </p>
          )}
          <Field title="Ruvning">
            <select className={controlClass} value={method} onChange={(e) => setMethod(e.target.value)}>
              {original && !original.incubator_type && <option value="">Inte angivet</option>}
              <option value="machine">{machine}</option>
              <option value="natural">{natural}</option>
            </select>
          </Field>
          {method === 'machine' && (
            <Field title="Maskinens namn eller modell (valfritt)">
              <input
                className={controlClass}
                name="machine"
                maxLength={80}
                defaultValue={
                  [natural, machine].includes(original?.incubator_type ?? '')
                    ? ''
                    : original?.incubator_type ?? ''
                }
              />
            </Field>
          )}
          <Field title="Ras (valfritt)">
            <input
              className={controlClass}
              name="breed"
              maxLength={80}
              defaultValue={original?.breed ?? ''}
            />
          </Field>
          {plus && (
            <Field title="Avelspar (valfritt)">
              <select className={controlClass} value={pair} onChange={(e) => setPair(e.target.value)}>
                <option value="">Inget valt</option>
                {pair && !pairs.data?.some((p) => p.id === pair) && (
                  <option value={pair}>{pairs.isPending ? 'Hämtar…' : 'Samma som tidigare'}</option>
                )}
                {pairs.data
                  ?.filter((p) => p.species.every((s) => s === species))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </Field>
          )}
          {pairs.isError && <p role="alert">Det gick inte att läsa avelsparen.</p>}
          {save.isError && (
            <p role="alert" className="text-sm text-destructive">
              Kunde inte spara kullen. {save.error.message}
            </p>
          )}
          <Button className="min-h-11" disabled={save.isPending || !preview}>
            {save.isPending ? 'Sparar…' : 'Spara kull'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function BatchCard({ batch, account, plus }: { batch: Batch; account: string; plus: boolean }) {
  const client = useQueryClient();
  const [editing, setEditing] = useState(false);
  const access = useQuery({
    queryKey: ['hatch-editor', account, batch.user_id],
    enabled: account !== batch.user_id,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('has_farm_role_for_owner', {
        _owner_uid: batch.user_id,
        _required_role: 'editor',
      });
      if (error) throw error;
      return data;
    },
  });
  const writable = account === batch.user_id || access.data === true;
  const done = batch.status !== 'incubating' || !!batch.outcome_date;
  const plan = hatchTimeline(batch, todayInTz('Europe/Stockholm'));
  const remove = useMutation({
    mutationFn: () => api.deleteHatching(batch.id),
    onSuccess: async () => {
      void client.invalidateQueries({ queryKey: ['hatchings'] });
      client.removeQueries({ queryKey: ['hatch-observations', batch.id] });
      try {
        await removeHatchPhotos(account, batch.id);
      } catch {
        toast({
          title: 'Kullen är borttagen',
          description:
            'Det gick inte att bekräfta att alla privata foton togs bort. Kontakta supporten om du hade bilder i kullen.',
          variant: 'destructive',
        });
      }
    },
  });
  if (!plan) return <p role="alert">Kontrollera startdatum för {batch.notes || 'kullen'}.</p>;
  const title = batch.notes || 'Kull ' + batch.start_date;
  const next = plan.milestones.find((m) => m.day >= plan.elapsed);
  return (
    <article className="min-w-0 space-y-4 rounded-2xl border bg-card p-4 sm:p-6">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2">
        <div className="min-w-0">
          <div className="text-xs font-medium text-muted-foreground break-words">
            {[plan.descriptor.label, batch.breed, batch.incubator_type].filter(Boolean).join(' · ')}
          </div>
          <h2 className="font-serif text-2xl break-words">{title}</h2>
        </div>
        {!done && writable && (
          <div className="flex">
            <Button
              variant="ghost"
              size="icon"
              className="size-11"
              aria-label={'Ändra ' + title}
              onClick={() => setEditing(true)}
            >
              <Pencil className="size-4" />
            </Button>
            {account === batch.user_id && (
              <Button
                variant="ghost"
                size="icon"
                className="size-11"
                disabled={remove.isPending}
                aria-label={'Ta bort ' + title}
                onClick={() => {
                  if (
                    window.confirm(
                      'Ta bort kullen och dess journal? Det går inte att ångra. En använd gratiskull förnyas inte.'
                    )
                  )
                    remove.mutate();
                }}
              >
                <Trash2 className="size-4" />
              </Button>
            )}
          </div>
        )}
        <p className="col-span-2 text-sm">
          {batch.egg_count} ägg · Start {batch.start_date}
        </p>
      </header>
      {editing && (
        <BatchForm owner={batch.user_id} plus={plus} batch={batch} close={() => setEditing(false)} />
      )}
      {remove.isError && <p role="alert">Kullen gick inte att ta bort.</p>}
      {access.isError && <p role="alert">Kunde inte bekräfta redigeringsrätt. Journalen visas i läsläge.</p>}
      {done ? (
        <div className="rounded-xl bg-primary/5 p-3">
          <strong>
            {batch.hatched_count == null
              ? 'Avslutad kull'
              : batch.hatched_count + ' av ' + batch.egg_count + ' kläckta'}
          </strong>
          {batch.outcome_date && <span> · {batch.outcome_date}</span>}
        </div>
      ) : (
        <section className="space-y-2" aria-label="Ruvning">
          <div className="flex flex-wrap justify-between gap-1 text-sm font-medium text-primary">
            <span>{plan.elapsed >= 0 ? 'Dag ' + plan.elapsed : 'Planerad kull'}</span>
            <span>{hatchSummary(plan)}</span>
          </div>
          <Progress
            aria-label="Tid till beräknad kläckning"
            value={Math.min(100, Math.max(0, (plan.elapsed / plan.duration) * 100))}
            className="h-2"
          />
          <p className="text-sm">
            Beräknad kläckning <strong>{plan.dates}</strong>
          </p>
          {next && (
            <details className="text-sm text-muted-foreground">
              <summary className="cursor-pointer py-1 font-medium text-foreground">
                {next.label} · {formatSvDate(next.date)}
              </summary>
              <p className="pb-2">{next.description}</p>
            </details>
          )}
        </section>
      )}
      <HatchJournal batch={batch} readOnly={!writable} />
      {done && <Offspring batch={batch} writable={writable} />}
      {!done && writable && plan.elapsed >= 0 && <HatchOutcome batch={batch} />}
    </article>
  );
}

function Offspring({ batch, writable }: { batch: Batch; writable: boolean }) {
  const [show, setShow] = useState(false);
  const birds = useQuery({ queryKey: ['hens'], queryFn: api.getHens, enabled: show });
  const chicks = birds.data?.filter(
    (b) => b.user_id === batch.user_id && b.hatch_session_id === batch.outcome_session_id
  );
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4">
        {batch.outcome_session_id && (
          <Button variant="link" className="px-0" aria-expanded={show} onClick={() => setShow(!show)}>
            Individer från kullen
          </Button>
        )}
        <BatchReport batch={batch} />
        {writable && batch.outcome_date && batch.hatched_count != null && <CorrectOutcome batch={batch} />}
      </div>
      {show &&
        (birds.isError ? (
          <p role="alert">Kunde inte hämta individer.</p>
        ) : birds.isPending ? (
          <p>Hämtar…</p>
        ) : chicks?.length ? (
          <ul className="grid grid-cols-2 gap-2">
            {chicks.map((c) => (
              <li key={c.id}>
                <Link to={'/app/hens/' + c.id} className="block rounded-xl border p-3 break-words underline">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p>Inga profiler är kopplade till kullen.</p>
        ))}
    </div>
  );
}

export default function Hatching() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const draftId = params.get('draft');
  const draft = useMemo(() => readToolDraft(draftId), [draftId]);
  const [newBatch, setNewBatch] = useState(false);
  const batches = useQuery({ queryKey: ['hatchings'], queryFn: api.getHatchings });
  const access = useQuery({
    queryKey: ['hatch-access', user?.id, user?.subscription_status],
    enabled: !!user,
    retry: 1,
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('can_start_hatch');
      if (error) throw error;
      return data;
    },
  });
  function close() {
    setNewBatch(false);
    if (draftId) {
      discardToolDraft(draftId);
      const next = new URLSearchParams(params);
      next.delete('draft');
      setParams(next, { replace: true });
    }
  }
  if (!user || batches.isPending) return <Skeleton className="h-40" />;
  if (batches.isError)
    return (
      <p role="alert">
        Kunde inte hämta kullarna. <Button onClick={() => void batches.refetch()}>Försök igen</Button>
      </p>
    );
  const upcoming = batches.data.filter((b) => b.status === 'incubating' && !b.outcome_date);
  const completed = batches.data.filter((b) => b.status !== 'incubating' || b.outcome_date);
  const plus = user.subscription_status === 'premium';
  return (
    <div data-private-content className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-serif text-xl">Mina kullar</h2>
        {access.data && (
          <Button className="min-h-11 gap-2" onClick={() => setNewBatch(true)}>
            <Plus className="size-4" />
            Ny kull
          </Button>
        )}
      </div>
      {access.isError ? (
        <p role="alert">
          Kunde inte kontrollera om du kan starta en kull.{' '}
          <Button variant="outline" onClick={() => void access.refetch()}>
            Försök igen
          </Button>
        </p>
      ) : access.isPending ? (
        <Skeleton className="h-8" />
      ) : !access.data ? (
        <div className="rounded-xl bg-muted/50 p-4 text-sm">
          Din första kull ingår gratis. Du kan fortsätta följa dina kullar här.{' '}
          <Link className="underline" to="/app/premium">
            Starta fler med Plus
          </Link>
        </div>
      ) : (
        !plus && (
          <p className="text-sm text-muted-foreground">
            Första kullen ingår gratis hela vägen till kläckning.
          </p>
        )
      )}
      {draftId && !draft && <p role="alert">Utkastet har gått ut. Ange startdatum och art igen.</p>}
      {access.data && (newBatch || draft?.kind === 'hatching') && (
        <BatchForm
          owner={user.id}
          plus={plus}
          draft={draft?.kind === 'hatching' ? draft : undefined}
          close={close}
        />
      )}
      {batches.data.length === 0 && (
        <div className="rounded-2xl border border-dashed p-6 text-center">
          <Egg className="mx-auto mb-2 size-7 text-primary" aria-hidden />
          <p className="font-serif text-xl">Ingen kull ännu</p>
          <Link to="/verktyg/klackningskalkylator" className="inline-block py-2 text-sm underline">
            Planera ruvningen i kalkylatorn
          </Link>
        </div>
      )}
      {upcoming.map((b) => (
        <BatchCard key={b.id} batch={b} account={user.id} plus={plus} />
      ))}
      {completed.length > 0 && <h2 className="pt-3 font-serif text-xl">Kläckresultat och kycklingboxar</h2>}
      {completed.map((b) => (
        <BatchCard key={b.id} batch={b} account={user.id} plus={plus} />
      ))}
      <AffiliateProductStrip category="klackning" title="Kläckningsutrustning" />
    </div>
  );
}
