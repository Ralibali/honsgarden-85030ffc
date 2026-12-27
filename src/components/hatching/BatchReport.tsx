import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileText, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { hatchSpecies, isSpecies } from '@/lib/hatchSpecies';
import { isNativePlatform } from '@/lib/nativePlatform';
import { withRequestTimeout } from '@/lib/requestTimeout';
import type { Tables } from '@/integrations/supabase/types';
import { byEgg, eggStates, listObservations, listWeeks, type EggState } from './journal';

type Batch = Pick<
  Tables<'hatchings'>,
  | 'id'
  | 'start_date'
  | 'outcome_date'
  | 'egg_count'
  | 'hatched_count'
  | 'species'
  | 'breed'
  | 'incubator_type'
  | 'notes'
>;

// Radix mounts this dialog directly under body. Keep print rules scoped to its lifetime.
const paper = `@media print {
  @page { size: A4 portrait; margin: 15mm }
  body > :not(.hg-batch-report), .hg-batch-report :is(button, label, [data-screen]) { display:none !important }
  html, body, body[data-scroll-locked] { padding:0 !important; margin:0 !important; overflow:visible !important; background:white }
  body > .hg-batch-report { position:static; display:block; transform:none; animation:none; overflow:visible;
    max-height:none; max-width:none; width:100%; padding:0; border:0; box-shadow:none; font:11pt/1.45 Arial,sans-serif }
  .hg-batch-report * { color:#172a22 !important; overflow-wrap:anywhere }
  .hg-batch-report h3 { margin-top:5mm; break-after:avoid }
  .hg-batch-report tr, .hg-batch-report li { break-inside:avoid }
}`;

async function readReport(id: string) {
  if (navigator.onLine === false) throw new Error('Offline');
  const [observations, weeks] = await withRequestTimeout(() =>
    Promise.all([listObservations(id), listWeeks(id)])
  );
  const latest = byEgg(observations.filter((row) => row.hatch_id === id));
  const counts = new Map<EggState, number>();
  for (const [current] of latest.values()) {
    counts.set(current.status, (counts.get(current.status) ?? 0) + 1);
  }
  return {
    counts,
    recorded: latest.size,
    weeks: weeks.filter((row) => row.hatch_id === id).sort((a, b) => a.week_no - b.week_no),
  };
}

function ReportBody({ batch }: { batch: Batch }) {
  const [includeNotes, setIncludeNotes] = useState(false);
  const [cannotPrint, setCannotPrint] = useState(false);
  const report = useQuery({
    queryKey: ['batch-report', batch.id],
    queryFn: () => readReport(batch.id),
    gcTime: 0,
    networkMode: 'always',
    refetchOnWindowFocus: false,
    retry: false,
  });
  if (report.isError)
    return (
      <div role="alert" className="space-y-2">
        <p>Hela rapporten kunde inte hämtas. Kontrollera anslutningen och försök igen.</p>
        <Button variant="outline" onClick={() => void report.refetch()}>
          Försök igen
        </Button>
      </div>
    );
  if (report.isPending) return <p role="status">Hämtar äggkarta och veckor…</p>;

  const { counts, recorded, weeks } = report.data;
  const { hatched_count: hatched, egg_count: eggs } = batch;
  const result = hatched !== null && Number.isInteger(hatched) && hatched >= 0 && hatched <= eggs && eggs > 0;
  const notesAvailable = !!batch.notes || weeks.some((w) => w.note);
  return (
    <>
      {includeNotes && batch.notes && <p className="min-w-0 break-words font-medium">{batch.notes}</p>}
      <div className="space-y-1 rounded-xl bg-primary/5 p-3">
        {result ? (
          <p>
            <strong className="font-serif text-2xl tabular-nums">
              {(hatched / eggs).toLocaleString('sv-SE', { style: 'percent', maximumFractionDigits: 1 })}
            </strong>
            {' · '}
            {hatched} av {eggs} insatta ägg kläcktes
          </p>
        ) : (
          <p>Kläckprocent saknas för den här kullen.</p>
        )}
        <p>Start {batch.start_date}</p>
        <p>{batch.outcome_date ? 'Resultat ' + batch.outcome_date : 'Resultatdatum saknas'}</p>
      </div>
      <div className="space-y-2">
        <h3 className="font-serif text-lg">Senaste status per ägg</h3>
        <dl className="divide-y">
          {Array.from(counts, ([status, amount]) => (
            <div key={status} className="flex justify-between py-1">
              <dt>{eggStates[status]?.label ?? 'Okänd status'}</dt>
              <dd>{amount}</dd>
            </div>
          ))}
          {eggs > recorded && (
            <div className="flex justify-between py-1">
              <dt>Utan observation</dt>
              <dd>{eggs - recorded}</dd>
            </div>
          )}
        </dl>
        <p className="text-xs text-muted-foreground">
          Kläckprocenten bygger på sparat resultat. Äggkartan kan vara ofullständig.
        </p>
      </div>
      <div className="space-y-2">
        <h3 className="font-serif text-lg">Veckor efter kläckning</h3>
        {weeks.length ? (
          <table className="w-full text-left tabular-nums">
            <thead>
              <tr>
                <th>Vecka</th>
                <th>Antal</th>
                <th>Temperatur</th>
              </tr>
            </thead>
            {weeks.map((w) => (
              <tbody key={w.week_no} className="border-t">
                <tr>
                  <th scope="row" className="py-1">
                    {w.week_no}
                  </th>
                  <td>{w.chick_count}</td>
                  <td>
                    {w.temperature_c === null ? 'Saknas' : w.temperature_c.toLocaleString('sv-SE') + ' °C'}
                  </td>
                </tr>
                {includeNotes && w.note && (
                  <tr>
                    <td colSpan={3} className="whitespace-pre-wrap pb-2 [overflow-wrap:anywhere]">
                      {w.note}
                    </td>
                  </tr>
                )}
              </tbody>
            ))}
          </table>
        ) : (
          <p>Inga veckor registrerade.</p>
        )}
      </div>
      {notesAvailable && (
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={includeNotes} onChange={(e) => setIncludeNotes(e.target.checked)} />
          Ta med kullens namn och privata veckoanteckningar
        </label>
      )}
      <div data-screen className="space-y-2">
        {cannotPrint || isNativePlatform() || typeof window.print !== 'function' ? (
          <p role="status">Öppna kullrapporten i en webbläsare för att skriva ut eller spara som PDF.</p>
        ) : (
          <>
            <Button
              className="w-full min-h-11 whitespace-normal"
              onClick={() => {
                try {
                  window.print();
                } catch {
                  setCannotPrint(true);
                }
              }}
            >
              <Printer aria-hidden /> Skriv ut eller spara som PDF
            </Button>
            <p className="text-xs text-muted-foreground">
              Välj A4. Stäng av sidhuvud och sidfot för att utelämna webbadressen.
            </p>
          </>
        )}
      </div>
    </>
  );
}

export default function BatchReport({ batch }: { batch: Batch }) {
  const species = isSpecies(batch.species) ? hatchSpecies[batch.species].label : 'Art saknas';
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" className="px-0" variant="link">
          <FileText aria-hidden /> Kullrapport
        </Button>
      </DialogTrigger>
      <DialogContent data-private-content className="hg-batch-report text-sm rounded-2xl p-4 sm:p-6">
        <style>{paper}</style>
        <div className="min-w-0 space-y-1 pr-8">
          <DialogTitle className="font-serif text-xl">Kullrapport</DialogTitle>
          <DialogDescription className="break-words">
            {[species, batch.breed, batch.incubator_type].filter(Boolean).join(' · ')}
          </DialogDescription>
        </div>
        <ReportBody key={batch.id} batch={batch} />
      </DialogContent>
    </Dialog>
  );
}
