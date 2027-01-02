import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import type { EggLog, Flock } from '@/lib/api';
import { CALCULATION_DRAFT_TTL, claimCalculation, clearCalculationDraft, reviewCalculation, weeklyEstimate,
  type CalculationInputs, type SavedCalculation } from '@/lib/eggCalculation';
import { readScoped, writeScoped } from '@/lib/userScopedStorage';

type Props = { accountId: string; eggs: EggLog[]; today: string };
type BookProps = Props & { flocks: Flock[]; flocksReady: boolean; openComposer: (date: string, flockId?: string) => void };
const dismissKey = 'last-egg-calculation-review';
const panelClass = 'mb-4 space-y-3 rounded-2xl border border-primary/20 bg-card p-4 text-sm sm:p-5';
const linkClass = 'inline-flex min-h-11 items-center text-primary font-medium underline underline-offset-4';
const queryKey = (id: string) => ['egg-calculation', id];

function useCalculation(accountId: string) {
  return useQuery({
    queryKey: queryKey(accountId), retry: false, networkMode: 'always',
    queryFn: async () => (await import('@/lib/eggCalculationApi')).readCalculation(accountId),
  });
}

function estimateSummary(input: CalculationInputs) {
  return `${input.hen_count} ${input.hen_count === 1 ? 'höna' : 'hönor'} · ${weeklyEstimate(input)} ägg per vecka`;
}

function Details({ input }: { input: CalculationInputs }) {
  return <dl className="space-y-1">
    {[
      ['Ägg per höna och vecka', input.eggs_per_hen_week, ''],
      ['Foder per månad', input.feed_cost_month, ' kr'],
      ['Övrigt per månad', input.other_cost_month, ' kr'],
      ['Pris per ägg', input.egg_price, ' kr'],
    ].map(([label, amount, unit]) => (
      <div key={label} className="flex flex-wrap justify-between gap-x-3">
        <dt>{label}</dt><dd className="tabular-nums">{amount.toLocaleString('sv-SE')}{unit}</dd>
      </div>
    ))}
  </dl>;
}

function CheckCount({ day }: { day: string }) {
  return <p>Kontrollera antalet ägg i befintliga plock för {day} innan veckan jämförs.</p>;
}

function Agda({ saved, week }: { saved: SavedCalculation; week: ReturnType<typeof reviewCalculation> }) {
  const difference = week.actual === null ? null : week.actual - weeklyEstimate(saved);
  return (
    <div className="space-y-1">
      <h2 className="font-serif text-xl">Agda följer upp din äggkalkyl</h2>
      <p>{saved.started_on} – {week.last}</p>
      {week.syncing ? <p>Det finns osynkade plock. Jämförelsen väntar tills de har sparats.</p>
        : week.invalid ? <CheckCount day={week.invalid} />
        : difference === null ? <p>{week.days} av 7 dagar loggade. Fyll i de dagar som saknas för att jämföra veckan.</p>
        : <p>Du loggade <strong>{week.actual} ägg</strong>. Det är {difference === 0 ? 'precis som i prognosen'
          : `${Math.abs(difference)} ${difference > 0 ? 'fler' : 'färre'} än prognosens ${weeklyEstimate(saved)}`}.</p>}
    </div>
  );
}

export function CalculationFollowUp({ accountId, today, eggs }: Props) {
  const { data: saved } = useCalculation(accountId);
  const [dismissed, setDismissed] = useState(() => readScoped(accountId, dismissKey, false));
  if (!saved || saved.draft_id === dismissed) return null;
  const week = reviewCalculation(saved, eggs, today);
  if (!week.due) return null;
  return (
    <section className={panelClass}>
      <Agda saved={saved} week={week} />
      {saved.flock_id && <p>Endast plock märkta med den valda flocken räknas.</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link className={linkClass} to="/app/eggs">Öppna Äggboken</Link>
        <Button variant="ghost" onClick={() => {
          writeScoped(accountId, dismissKey, saved.draft_id);
          setDismissed(saved.draft_id);
        }}>Dölj här</Button>
      </div>
    </section>
  );
}

export function EggCalculationPanel({ accountId, eggs, today, flocks, flocksReady, openComposer }: BookProps) {
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const importing = params.get('kalkyl') === '1';
  const [draft, setDraft] = useState(() => importing ? claimCalculation(accountId) : null);
  const [selection, setTarget] = useState('all');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const mounted = useRef(false);
  const [error, setError] = useState('');
  const query = useCalculation(accountId);
  const saved = query.data;
  const ownFlocks = flocks.filter(f => f.user_id === accountId);
  const target = selection === 'new' && flocksReady && ownFlocks.length === 0 || ownFlocks.some(f => f.id === selection)
    ? selection : 'all';

  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (!importing || !draft) return;
    const timer = window.setTimeout(() => {
      clearCalculationDraft();
      setDraft(null);
    }, Math.max(0, draft.created + CALCULATION_DRAFT_TTL - Date.now()));
    return () => window.clearTimeout(timer);
  }, [importing, draft]);

  function finishReview() {
    clearCalculationDraft();
    setDraft(null);
    const next = new URLSearchParams(params);
    next.delete('kalkyl');
    setParams(next, { replace: true });
  }

  async function save() {
    if (!mounted.current || saving.current || busy || !draft || !query.isSuccess) return;
    if (claimCalculation(accountId)?.draft_id !== draft.draft_id) {
      setDraft(null);
      return;
    }
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      const api = await import('@/lib/eggCalculationApi');
      if (!mounted.current) return;
      const result = await api.saveCalculation(accountId, draft, saved?.draft_id ?? null, target);
      if (!mounted.current) return;
      client.setQueryData(queryKey(accountId), result);
      if (target === 'new') await client.invalidateQueries({ queryKey: ['flocks'] });
      if (mounted.current) finishReview();
    } catch {
      if (!mounted.current) return;
      setError('Det gick inte att bekräfta att kalkylen sparats. Kontrollera uppgifterna och försök igen.');
      void query.refetch();
    } finally {
      saving.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  async function remove() {
    if (!saved || busy || !window.confirm('Ta bort kalkylen? Din flock och dina plock finns kvar.')) return;
    setBusy(true);
    setError('');
    try {
      const api = await import('@/lib/eggCalculationApi');
      await api.deleteCalculation(accountId, saved.draft_id);
      client.setQueryData(queryKey(accountId), null);
    } catch {
      setError('Kunde inte ta bort kalkylen. Försök igen.');
      void query.refetch();
    } finally { setBusy(false); }
  }

  if (importing) return (
    <section className={panelClass} aria-label="Granska äggkalkyl">
      {draft ? <>
        <h2 className="font-serif text-xl">{estimateSummary(draft)}</h2>
        <Details input={draft} />
        <p>Privat prognos. Inga hönor, plock eller utgifter registreras. Agda följer upp i appen efter sju dagar.</p>
        {query.isError ? <div role="alert">
          <p>Det går inte att läsa eller spara kalkyler just nu. Du kan fortsätta använda Äggboken.</p>
          <Button variant="outline" onClick={() => void query.refetch()}>Försök igen</Button>
        </div> : query.isPending ? <p role="status">Hämtar tidigare kalkyl…</p> : <>
          <label className="block font-medium" htmlFor="calculation-flock">Vilka plock ska Agda räkna?</label>
          <select id="calculation-flock" disabled={busy} value={target} onChange={event => setTarget(event.target.value)}
            className="min-h-11 w-full rounded-xl border border-input bg-background px-3 text-base">
            <option value="all">Alla plock på gården</option>
            {ownFlocks.map(flock => <option key={flock.id} value={flock.id}>{flock.name}</option>)}
            {flocksReady && !ownFlocks.length && <option value="new">Skapa min första flock (Min flock)</option>}
          </select>
          {target !== 'all' && <p>Endast plock du märker med flocken räknas. Snabbloggning utan flock ingår inte.</p>}
          {saved && <p>Din kalkyl från {saved.started_on} ersätts och en ny vecka börjar idag.</p>}
          <Button className="min-h-11" disabled={busy} onClick={save}>
            {busy ? 'Sparar…' : saved ? 'Ersätt kalkylen' : 'Bekräfta och spara'}
          </Button>
        </>}
      </> : <>
        <p role="status">Inget aktuellt utkast i den här fliken. Öppna kalkylatorn igen för att spara ett nytt.</p>
        <Link className={linkClass} to="/verktyg/aggkalkylator">Till äggkalkylatorn</Link>
      </>}
      {error && <p role="alert">{error}</p>}
      <Button variant="ghost" disabled={busy} onClick={finishReview}>{draft ? 'Avbryt' : 'Stäng'}</Button>
    </section>
  );

  if (!saved) return null;
  const week = reviewCalculation(saved, eggs, today);
  const flock = ownFlocks.find(f => f.id === saved.flock_id);
  return (
    <section className={panelClass}>
      {week.due ? <Agda saved={saved} week={week} /> : <>
        <h2 className="font-serif text-xl">Prognos · {estimateSummary(saved)}</h2>
        {week.invalid ? <CheckCount day={week.invalid} />
          : <p>{week.days} av 7 dagar loggade. Agda följer upp {week.reviewOn}.</p>}
      </>}
      <p>{saved.flock_id ? `Bara plock märkta med ${flock?.name ?? 'din valda flock'} räknas.` : 'Alla plock på gården räknas.'}</p>
      {week.missing && !week.syncing && !week.invalid && (!saved.flock_id || flock) && <Button className="min-h-11"
        onClick={() => openComposer(week.missing!, saved.flock_id ?? undefined)}>
        Logga {week.missing === today ? 'dagens plock' : week.missing}
      </Button>}
      <details>
        <summary className="cursor-pointer py-3 font-medium">Visa sparad kalkyl</summary>
        <p className="mb-2">{estimateSummary(saved)}</p>
        <Details input={saved} />
        <div className="flex flex-wrap items-center justify-between">
          <Link className={linkClass} to="/verktyg/aggkalkylator">Räkna på nytt</Link>
          <Button variant="ghost" disabled={busy} onClick={remove}>Ta bort kalkyl</Button>
        </div>
      </details>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
