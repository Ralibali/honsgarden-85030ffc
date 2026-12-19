import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, controlClass, useFarmAction } from '@/components/farm/Fields';
import { addDaysIso } from '@/lib/isoDay';
import { formatSvDate } from '@/lib/tools/hatchCalculator';
import { listWeeks, saveWeek, type Week, type Batch } from './journal';

const weekKey = (id: string) => ['hatch-weeks', id] as const;
function weekRange(start: string, week: number) {
  const offset = (week - 1) * 7;
  return formatSvDate(addDaysIso(start, offset)!) + ' – ' + formatSvDate(addDaysIso(start, offset + 6)!);
}

export function Brooder({ batch, week, readOnly }: { batch: Batch; week: number; readOnly: boolean }) {
  const latest = Math.min(week, 52);
  const [selected, setSelected] = useState(latest);
  const query = useQuery({
    queryKey: weekKey(batch.id),
    queryFn: () => listWeeks(batch.id),
    networkMode: 'always',
    gcTime: 60_000,
    staleTime: 0,
  });
  // A failed background refresh must not unmount a form with unsaved edits.
  if (query.isError && !query.data)
    return (
      <Button type="button" variant="ghost" onClick={() => query.refetch()}>
        Läs in veckorna igen
      </Button>
    );
  if (!query.data)
    return (
      <p role="status" className="mt-3 text-sm">
        Hämtar kycklingboxen…
      </p>
    );
  const existing = query.data.find((row) => row.week_no === selected);
  const previous = query.data.find((row) => row.week_no < selected);
  return (
    <section aria-label="Kycklingbox" className="mt-4 grid min-w-0 gap-3">
      {!readOnly && (
        <>
          <Field title="Vecka efter kläckning">
            <select
              className={controlClass}
              value={selected}
              onChange={(event) => {
                setSelected(Number(event.target.value));
              }}
            >
              {Array.from({ length: latest }, (_, i) => latest - i).map((n) => (
                <option key={n} value={n}>
                  {n} · {weekRange(batch.outcome_date!, n)}
                </option>
              ))}
            </select>
          </Field>
          <WeekForm
            key={selected}
            batch={batch}
            selected={selected}
            existing={existing}
            previous={previous}
          />
        </>
      )}
      {query.data.length ? (
        <ol aria-label="Veckohistorik" className="divide-y border-t text-sm">
          {query.data.map((row) => (
            <li key={row.week_no} className="space-y-1 py-3">
              <div className="flex flex-wrap justify-between gap-1">
                <strong>Vecka {row.week_no}</strong>
                <span className="text-muted-foreground">{weekRange(batch.outcome_date!, row.week_no)}</span>
              </div>
              <WeekDetails row={row} />
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">Inga veckor sparade än.</p>
      )}
    </section>
  );
}

function WeekDetails({ row }: { row: Week }) {
  return (
    <>
      <p>
        {row.chick_count} {row.chick_count === 1 ? 'kyckling' : 'kycklingar'}
        {row.temperature_c != null && ' · ' + row.temperature_c.toLocaleString('sv-SE') + ' °C'}
      </p>
      {row.note && <p className="whitespace-pre-wrap break-words">{row.note}</p>}
    </>
  );
}

function WeekForm({
  batch,
  selected,
  existing,
  previous,
}: {
  batch: Batch;
  selected: number;
  existing?: Week;
  previous?: Week;
}) {
  const [count, setCount] = useState(
    String(existing?.chick_count ?? previous?.chick_count ?? batch.hatched_count)
  );
  const [temp, setTemp] = useState(String(existing?.temperature_c ?? ''));
  const [note, setNote] = useState(existing?.note ?? '');
  // Keep the draft tied to what was displayed when the form opened. A refetch
  // must never advance its version until the editor reviews the other changes.
  const [version, setVersion] = useState(existing?.updated_at ?? null);
  const changed = (existing?.updated_at ?? null) !== version;
  const action = useFarmAction();
  const [saved, setSaved] = useState(false);
  const qc = useQueryClient();

  return (
    <form
      onChange={() => setSaved(false)}
      onSubmit={(event) => {
        event.preventDefault();
        if (changed) return;
        setSaved(false);
        void action.perform(async () => {
          const row = await saveWeek(
            {
              hatch_id: batch.id,
              week_no: selected,
              chick_count: Number(count),
              note: note.trim() || null,
              temperature_c: temp ? Number(temp) : null,
            },
            version
          );
          const queryKey = weekKey(batch.id);
          if (!row) {
            const latest = await qc.fetchQuery({
              queryKey,
              queryFn: () => listWeeks(batch.id),
              staleTime: 0,
              retry: false,
            });
            const current = latest.find((week) => week.week_no === selected);
            if (!current || current.updated_at === version)
              throw new Error('Kunde inte uppdatera veckan. Kontrollera din behörighet.');
            return '';
          }
          setVersion(row.updated_at);
          qc.setQueryData<Week[]>(queryKey, (weeks) =>
            [row, ...(weeks ?? []).filter((week) => week.week_no !== selected)].sort(
              (a, b) => b.week_no - a.week_no
            )
          );
          await qc.invalidateQueries({ queryKey });
          setSaved(true);
          return '';
        });
      }}
    >
      <fieldset disabled={action.pending} className="grid min-w-0 gap-3 rounded-xl bg-muted/40 p-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field title="Antal kycklingar">
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={batch.hatched_count}
              required
              className={controlClass}
              value={count}
              onChange={(e) => setCount(e.target.value)}
            />
          </Field>
          <Field title="Uppmätt temperatur (°C)">
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              min={-50}
              max={80}
              className={controlClass}
              value={temp}
              onChange={(e) => setTemp(e.target.value)}
            />
          </Field>
        </div>
        <Field title="Beteende och utveckling">
          <textarea
            maxLength={1000}
            rows={2}
            className={controlClass}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        {changed && (
          <div role="alert" className="space-y-2 rounded-xl border bg-card p-3 text-sm">
            <p className="font-medium">Vecka {selected} har ändrats. Ditt utkast finns kvar ovan.</p>
            {existing ? (
              <>
                <strong>Senast sparat</strong>
                <WeekDetails row={existing} />
                <p>Jämför uppgifterna innan du sparar igen.</p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setCount(String(existing.chick_count));
                      setTemp(String(existing.temperature_c ?? ''));
                      setNote(existing.note ?? '');
                      setVersion(existing.updated_at);
                      setSaved(false);
                    }}
                  >
                    Använd sparad vecka
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setVersion(existing.updated_at);
                      setSaved(false);
                    }}
                  >
                    Behåll mitt utkast
                  </Button>
                </div>
              </>
            ) : (
              <p>Veckan kan inte längre läsas. Kontrollera din behörighet.</p>
            )}
          </div>
        )}
        {!changed && action.message && (
          <p role="alert" className="text-sm">
            {action.message}
          </p>
        )}
        <Button type="submit" disabled={changed}>
          {action.pending && <Loader2 className="animate-spin" />}
          {version ? 'Uppdatera vecka' : 'Spara vecka'} {selected}
        </Button>
      </fieldset>
      {saved && !changed && (
        <p role="status" className="mt-2 text-sm">
          Vecka {selected} sparad.
        </p>
      )}
    </form>
  );
}
