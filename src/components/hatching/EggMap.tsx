import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Field, controlClass, useFarmAction } from '@/components/farm/Fields';
import { daysBetweenIso } from '@/lib/isoDay';
import { cn } from '@/lib/utils';
import {
  byEgg,
  eggStates,
  getPhoto,
  listObservations,
  observationKey,
  recordEgg,
  validPhoto,
  type Batch,
  type EggState,
  type Observation,
} from './journal';

const pageSize = 30;
const states = Object.keys(eggStates) as EggState[];

type MapProps = { batch: Batch; today: string; readOnly: boolean };

export function EggMap({ batch, today, readOnly }: MapProps) {
  const [selected, setSelected] = useState<number | null>(null);
  const [sequenceDay, setSequenceDay] = useState(today);
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState<'all' | 'empty' | EggState>('all');
  const [message, setMessage] = useState('');
  const query = useQuery({
    queryKey: observationKey(batch.id),
    queryFn: () => listObservations(batch.id),
    networkMode: 'always',
    gcTime: 60_000,
    staleTime: 0,
  });
  const grouped = useMemo(() => byEgg(query.data ?? []), [query.data]);
  if (query.isError)
    return (
      <Button type="button" variant="ghost" onClick={() => query.refetch()}>
        Läs in äggkartan igen
      </Button>
    );
  if (query.isPending)
    return (
      <p role="status" className="mt-3 text-sm">
        Hämtar äggkartan…
      </p>
    );
  const eggs = Array.from({ length: batch.egg_count }, (_, i) => i + 1);
  const stateOf = (n: number) => grouped.get(n)?.[0]?.status ?? 'empty';
  const visible = filter === 'all' ? eggs : eggs.filter((n) => stateOf(n) === filter);
  const cursor = Math.max(0, Math.min(page, Math.ceil(visible.length / pageSize) - 1));
  const offset = cursor * pageSize;
  const canEdit = !readOnly && batch.start_date <= today;

  return (
    <section aria-label="Äggkarta" className="mt-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p>
          {grouped.size} av {batch.egg_count} kontrollerade
        </p>
        <select
          aria-label="Filtrera ägg"
          className="min-h-11 max-w-full rounded-xl border bg-card px-2"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value as typeof filter);
            setPage(0);
          }}
        >
          <option value="all">Alla ägg</option>
          <option value="empty">Ej kontrollerade ({batch.egg_count - grouped.size})</option>
          {states.map((s) => (
            <option key={s} value={s}>
              {eggStates[s].label} ({eggs.filter((n) => stateOf(n) === s).length})
            </option>
          ))}
        </select>
      </div>
      {visible.length === 0 && <p className="text-sm text-muted-foreground">Inga ägg med den statusen.</p>}
      {visible.length > 0 && (
        <div
          className="grid gap-1 rounded-2xl bg-secondary/60 p-2 shadow-inner"
          style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(48px, 1fr))' }}
        >
          {visible.slice(offset, offset + pageSize).map((n) => {
            const status = stateOf(n);
            const shell =
              status === 'empty'
                ? { label: 'Ej kontrollerat', shell: '#edd5b8', mark: '' }
                : eggStates[status];
            return (
              <button
                type="button"
                key={n}
                aria-label={'Ägg ' + n + ', ' + shell.label}
                title={shell.label}
                onClick={() => {
                  setMessage('');
                  setSequenceDay(today);
                  setSelected(n);
                }}
                aria-haspopup="dialog"
                className="group relative grid min-h-[62px] place-items-center rounded-xl hover:bg-card/70 focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span
                  className="grid h-[51px] w-[39px] place-content-center text-sm font-semibold tabular-nums text-stone-800 shadow-md transition-transform motion-safe:group-hover:-translate-y-0.5"
                  style={{
                    backgroundColor: shell.shell,
                    borderRadius: '50% 50% 48% 48% / 62% 62% 38% 38%',
                    backgroundImage:
                      'radial-gradient(ellipse at 34% 23%, #ffffffaa, transparent 47%), radial-gradient(ellipse at 40% 40%, transparent 47%, #56291b38 90%)',
                    transform: 'rotate(' + (((n * 7) % 9) - 4) + 'deg)',
                  }}
                >
                  {n}
                </span>
                {shell.mark && (
                  <span className="absolute bottom-0 right-0 grid size-5 place-content-center rounded-full border border-card bg-foreground text-xs font-bold text-background">
                    {shell.mark}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
      {visible.length > pageSize && (
        <div className="flex items-center justify-between text-sm">
          <Button
            type="button"
            variant="outline"
            aria-label="Föregående ägg"
            disabled={!cursor}
            onClick={() => setPage(cursor - 1)}
          >
            <ChevronLeft />
          </Button>
          {offset + 1}–{Math.min(offset + pageSize, visible.length)} av {visible.length}
          <Button
            type="button"
            variant="outline"
            aria-label="Fler ägg"
            disabled={offset + pageSize >= visible.length}
            onClick={() => setPage(cursor + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
      )}
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {states
          .filter((s) => eggs.some((n) => stateOf(n) === s))
          .map((s) => (
            <li key={s}>
              <b>{eggStates[s].mark}</b> {eggStates[s].label}
            </li>
          ))}
      </ul>
      {batch.start_date > today && (
        <p className="text-sm">Du kan logga observationer från {batch.start_date}.</p>
      )}
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
      {selected !== null && (
        <EggDetails
          key={selected}
          batch={batch}
          today={today}
          readOnly={!canEdit}
          egg={selected}
          initialDay={sequenceDay}
          history={grouped.get(selected) ?? []}
          onClose={() => setSelected(null)}
          onSaved={(next, day) => {
            setSequenceDay(day);
            setMessage('Ägg ' + selected + ' sparat.');
            if (next) setPage(Math.floor((next - 1) / pageSize));
            setSelected(next);
          }}
          next={filter === 'all' && selected < batch.egg_count ? selected + 1 : null}
        />
      )}
    </section>
  );
}

function EggDetails({
  batch,
  egg,
  history,
  today,
  initialDay,
  readOnly,
  next,
  onSaved,
  onClose,
}: MapProps & {
  egg: number;
  history: Observation[];
  initialDay: string;
  next: number | null;
  onSaved: (next: number | null, day: string) => void;
  onClose: () => void;
}) {
  const action = useFarmAction();
  const qc = useQueryClient();
  const [state, setState] = useState<EggState>(history[0]?.status ?? 'observed');
  const [day, setDay] = useState(initialDay);
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const invalid = file && !validPhoto(file);
  function save(move: boolean) {
    if (invalid || readOnly) return;
    void action.perform(async () => {
      if (!day || day < batch.start_date || day > today)
        throw new Error('Välj ett datum från ruvningens start till idag.');
      await recordEgg(
        batch.user_id,
        { hatch_id: batch.id, egg_no: egg, status: state, observed_on: day, note: note.trim() || null },
        file
      );
      await qc.invalidateQueries({ queryKey: observationKey(batch.id) });
      onSaved(move ? next : null, day);
      return 'Sparat.';
    });
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !action.pending) onClose();
      }}
    >
      <DialogContent className="min-w-0 grid-cols-1 rounded-2xl p-4 sm:p-6">
        <DialogHeader className="pr-10 text-left">
          <DialogTitle className="font-serif text-xl">Ägg {egg}</DialogTitle>
          <DialogDescription>
            {history.length
              ? 'Senast ' + history[0].observed_on + ' · ' + eggStates[history[0].status].label
              : 'Inga observationer än'}
          </DialogDescription>
        </DialogHeader>
        {!readOnly && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              save(false);
            }}
          >
            <fieldset disabled={action.pending} className="grid min-w-0 gap-3">
              <Field title="Datum">
                <input
                  className={controlClass}
                  type="date"
                  min={batch.start_date}
                  max={today}
                  required
                  value={day}
                  onChange={(e) => setDay(e.target.value)}
                />
              </Field>
              <fieldset className="grid grid-cols-2 gap-1.5">
                <legend className="mb-1.5 text-sm font-medium">Status</legend>
                {states.map((s) => (
                  <label
                    key={s}
                    className={cn(
                      'flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border px-2 text-sm has-[:focus-visible]:ring-2',
                      state === s ? 'border-primary bg-primary/10 font-medium' : 'bg-card'
                    )}
                  >
                    <input
                      className="sr-only"
                      type="radio"
                      name="eggState"
                      value={s}
                      checked={state === s}
                      onChange={() => setState(s)}
                    />
                    <span
                      aria-hidden
                      className="grid size-5 shrink-0 place-content-center rounded-full text-stone-800"
                      style={{ backgroundColor: eggStates[s].shell }}
                    >
                      {eggStates[s].mark}
                    </span>
                    {eggStates[s].label}
                  </label>
                ))}
              </fieldset>
              <Field title="Anteckning">
                <textarea
                  rows={2}
                  className={controlClass}
                  maxLength={1000}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                />
              </Field>
              <label className="flex min-h-11 min-w-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-primary/70 px-2 text-sm has-[:focus-visible]:ring-2">
                <Camera className="size-4 shrink-0" />
                <span className="truncate">{file?.name ?? 'Lägg till foto'}</span>
                <input
                  aria-label="Lägg till foto"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    setFile(e.target.files?.[0] ?? null);
                    e.target.value = '';
                  }}
                />
              </label>
              {file && (
                <div>
                  {invalid ? (
                    <p role="alert" className="text-sm">
                      Välj JPG, PNG eller WebP, högst 16 MB.
                    </p>
                  ) : (
                    <Photo blob={file} alt="Valt foto" />
                  )}
                  <Button type="button" variant="ghost" onClick={() => setFile(null)}>
                    Ta bort foto
                  </Button>
                </div>
              )}
              {action.message && (
                <p role="alert" className="text-sm">
                  {action.message}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button className="grow" type="submit" disabled={invalid}>
                  {action.pending && <Loader2 className="animate-spin" />}Spara
                </Button>
                {next && (
                  <Button
                    className="grow"
                    type="button"
                    variant="outline"
                    disabled={invalid}
                    onClick={(event) => {
                      if (event.currentTarget.form?.reportValidity()) save(true);
                    }}
                  >
                    Spara och nästa
                  </Button>
                )}
              </div>
            </fieldset>
          </form>
        )}
        {history.length > 0 && (
          <ol className="divide-y border-t text-sm" aria-label="Historik">
            {history.map((entry) => (
              <li key={entry.id} className="space-y-1 py-3">
                <div className="flex flex-wrap justify-between gap-1">
                  <strong>{eggStates[entry.status].label}</strong>
                  <span className="text-muted-foreground">
                    Dag {daysBetweenIso(batch.start_date, entry.observed_on)} · {entry.observed_on}
                  </span>
                </div>
                {entry.note && <p className="whitespace-pre-wrap break-words">{entry.note}</p>}
                {entry.photo_path && (
                  <JournalPhoto
                    batch={batch}
                    path={entry.photo_path}
                    alt={'Ägg ' + egg + ', ' + entry.observed_on}
                  />
                )}
              </li>
            ))}
          </ol>
        )}
      </DialogContent>
    </Dialog>
  );
}

function JournalPhoto({ batch, path, alt }: { batch: Batch; path: string; alt: string }) {
  const query = useQuery({
    queryKey: ['egg-photo', path],
    queryFn: () => getPhoto(batch, path),
    gcTime: 0,
    networkMode: 'always',
  });
  if (query.isError)
    return (
      <Button type="button" variant="ghost" onClick={() => query.refetch()}>
        Hämta fotot igen
      </Button>
    );
  return query.data ? <Photo blob={query.data} alt={alt} /> : <p>Hämtar foto…</p>;
}

function Photo({ blob, alt }: { blob: Blob; alt: string }) {
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    const url = URL.createObjectURL(blob);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  return src ? (
    <img className="max-h-72 w-full rounded-xl bg-muted object-contain" src={src} alt={alt} />
  ) : null;
}
