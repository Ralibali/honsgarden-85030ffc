import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { api, type EggLog } from '@/lib/api';
import { buildEggCarton, changeCartonEggTrait, type CartonEgg } from '@/lib/eggCarton';
import { shellColorLabel, type ShellTrait } from '@/lib/eggColors';
import { invalidateEggQueries } from '@/lib/eggQueryCache';
import { ShellEgg } from '@/components/eggs/ShellEgg';
import { hapticSuccess } from '@/lib/haptics';
import { toast } from '@/hooks/use-toast';

const PAGE_SIZE = 12;
const ROW_SIZE = 6;
const slotClasses = 'quick-egg-log__slot flex min-h-12 min-w-0 w-full max-w-full items-center justify-center rounded-xl border border-[#e3e4da] px-0 py-1';
const pageButtonClasses = 'inline-flex min-h-11 min-w-11 items-center justify-center gap-1';
const editorButtonClasses = 'inline-flex min-h-11 items-center justify-center gap-2 border px-2 py-2.5 text-sm font-semibold';
const editorSurfaceClasses = 'dark:[--egg-soft-bg:#353c2e]';
const emptySlotStyle = { background: 'var(--egg-slot-bg, #f7f5ef)' };
const filledSlotStyle = { background: 'var(--egg-filled-bg, #fff)', animation: 'egg-appear .2s ease-out' };
const emptyEggOutline = { width: 14, height: 18, borderRadius: '50% / 60% 60% 40% 40%', border: '1.5px dashed var(--egg-line)' };
const mutedStyle = { color: 'var(--egg-muted)' };
const editorHeadingStyle = { margin: 0, color: 'var(--egg-ink)', fontFamily: 'inherit', fontSize: '.9375rem', lineHeight: 1.3, fontWeight: 700 };
const editorColorStyle = { margin: '3px 0 0', color: 'var(--egg-muted)', fontSize: '.8125rem' };
const editorFrameStyle = { borderColor: 'var(--egg-line)', background: 'var(--egg-editor-bg, #fff)', borderRadius: 14, boxShadow: '0 12px 28px rgb(36 61 47 / .14)', animation: 'egg-appear .18s ease-out' };
const editorSurfaceStyle = { borderRadius: 10, background: 'var(--egg-soft-bg, #f7f5ef)' };
const editorButtonStyle = { borderRadius: 10, lineHeight: 1.35, borderColor: 'var(--egg-control-border, var(--egg-line))' };
const editorSaveStyle = { ...editorButtonStyle, minHeight: 44, padding: '10px 8px', gap: 8, fontSize: '.875rem', borderColor: 'transparent' };
const editorToggleStyle = { ...editorSurfaceStyle, ...editorButtonStyle };
const editorDotStyle = { border: '1.5px solid currentColor' };
const selectedDotStyle = { ...editorDotStyle, background: 'currentColor' };
const editorMessageStyle = { lineHeight: 1.5 };
const traitLabels: Record<ShellTrait, string> = {
  speckled: 'fläckar', bloom: 'synlig bloom', both: 'fläckar och synlig bloom',
};

interface Props {
  entries: EggLog[];
  hens: readonly { id: string; name: string }[];
  ownerId?: string;
  date: string;
  busy?: boolean;
}

interface Selection {
  egg: CartonEgg;
  slot: number;
}

/** The carton is a view of saved registrations, never a second egg counter. */
export function DashboardEggCarton({ entries, hens, ownerId, date, busy = false }: Props) {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(0);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [online, setOnline] = useState(() => navigator.onLine);
  const mounted = useRef(true);
  const activeScope = useRef({ ownerId, date });
  activeScope.current = { ownerId, date };
  const saveInFlight = useRef(false);
  const tray = useRef<HTMLDivElement>(null);

  const total = buildEggCarton(entries, hens, { limit: 0 }).total;
  const lastPage = Math.max(0, Math.ceil(total / PAGE_SIZE) - 1);
  const visiblePage = Math.min(page, lastPage);
  const offset = visiblePage * PAGE_SIZE;
  const carton = buildEggCarton(entries, hens, { offset, limit: PAGE_SIZE });
  const slots = carton.eggs.length > ROW_SIZE ? PAGE_SIZE : ROW_SIZE;
  const previousTotal = useRef(total);

  useEffect(() => {
    if (total > previousTotal.current) setPage(0);
    previousTotal.current = total;
  }, [total]);

  useEffect(() => {
    mounted.current = true;
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      mounted.current = false;
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  const sameScope = (savedOwner: string | undefined, savedDate: string) => mounted.current
    && activeScope.current.ownerId === savedOwner && activeScope.current.date === savedDate;

  const closeEditor = (slot: number) => {
    setSelection(null);
    // Saving may replace the egg's group key; restore focus by its visible slot.
    window.requestAnimationFrame(() => {
      if (mounted.current) tray.current?.querySelector<HTMLButtonElement>(`button[data-carton-slot="${slot}"]`)?.focus();
    });
  };

  const update = useMutation({
    networkMode: 'always',
    mutationFn: async ({ selected, trait, savedOwner }: { selected: Selection; trait?: ShellTrait; savedOwner?: string }) => {
      if (!savedOwner || !sameScope(savedOwner, selected.egg.entry.date)) throw new Error('Logga in igen innan du ändrar ägget.');
      return api.updateEggRecord(selected.egg.entry, changeCartonEggTrait(selected.egg, trait), savedOwner);
    },
    onSuccess: async (saved, { selected, savedOwner }) => {
      if (!sameScope(savedOwner, selected.egg.entry.date)) return;
      await queryClient.cancelQueries({ queryKey: ['eggs'] });
      if (!sameScope(savedOwner, selected.egg.entry.date)) return;
      queryClient.setQueryData<EggLog[]>(['eggs'], old => old?.map(entry => entry.id === saved.id ? saved : entry));
      closeEditor(selected.slot);
      hapticSuccess();
      toast({ title: 'Äggets utseende är sparat' });
      void invalidateEggQueries(queryClient);
    },
    onError: (_error, { selected, savedOwner }) => {
      if (sameScope(savedOwner, selected.egg.entry.date)) void invalidateEggQueries(queryClient);
    },
    onSettled: () => { saveInFlight.current = false; },
  });

  const selectEgg = (egg: CartonEgg, slot: number) => {
    if (saveInFlight.current) return;
    update.reset();
    // The demo store and query cache may update in place. Keep the exact snapshot
    // that the user selected for the API's optimistic concurrency checks.
    const entry: EggLog = {
      ...egg.entry,
      shell_colors: egg.entry.shell_colors && { ...egg.entry.shell_colors },
      shell_traits: egg.entry.shell_traits && Object.fromEntries(
        Object.entries(egg.entry.shell_traits).map(([shade, traits]) => [shade, { ...traits }]),
      ),
    };
    setSelection({ egg: { ...egg, entry }, slot });
  };

  return (
    <div className="dashboard-egg-carton" data-testid="egg-carton">
      <div className="quick-egg-log__tray grid grid-cols-6 gap-1.5" ref={tray} role="group" aria-label="Dagens äggkarta">
        {Array.from({ length: slots }, (_, index) => {
          const egg = carton.eggs[index];
          if (!egg) return <span key={`empty-${index}`} className={`${slotClasses} is-empty`} style={emptySlotStyle} aria-hidden="true"><span style={emptyEggOutline} /></span>;
          const pending = /^(pending|temp)-/.test(egg.entry.id);
          const label = `Ägg ${offset + index + 1}${egg.henName ? ` från ${egg.henName}` : ''}, ${shellColorLabel(egg.shade) ?? 'Ej färgbestämd'}${egg.trait ? `, ${traitLabels[egg.trait]}` : ''}`;
          return (
            <button type="button" key={egg.key} data-carton-slot={index} data-shade={egg.shade} data-trait={egg.trait ?? 'plain'}
              className={`${slotClasses} is-filled${selection?.egg.key === egg.key ? ' is-selected' : ''}`}
              style={filledSlotStyle}
              aria-label={`${label}${pending ? ', väntar på att sparas' : ', ändra fläckar och bloom'}`}
              aria-expanded={selection?.egg.key === egg.key}
              aria-controls={selection?.egg.key === egg.key ? 'dashboard-egg-editor' : undefined}
              disabled={pending || busy || update.isPending || !ownerId}
              onClick={() => selectEgg(egg, index)} title={label}>
              <ShellEgg shade={egg.shade} trait={egg.trait} size={34} />
            </button>
          );
        })}
      </div>
      {total > PAGE_SIZE && (
        <nav className="flex items-center justify-between gap-2 text-xs" style={mutedStyle} aria-label="Bläddra i äggkartan">
          <button type="button" className={pageButtonClasses} disabled={visiblePage === 0 || update.isPending} aria-label="Föregående ägg"
            onClick={() => { setSelection(null); setPage(visiblePage - 1); }}><ChevronLeft size={17} aria-hidden="true" /></button>
          <span>{offset + 1}–{Math.min(offset + PAGE_SIZE, total)} av {total}</span>
          <button type="button" className={pageButtonClasses} disabled={!carton.hasMore || update.isPending} aria-label="Visa fler ägg"
            onClick={() => { setSelection(null); setPage(visiblePage + 1); }}>
            {carton.hasMore && <span>+{total - offset - PAGE_SIZE}</span>}<ChevronRight size={17} aria-hidden="true" />
          </button>
        </nav>
      )}
      {selection && (
        <EggAppearanceEditor key={selection.egg.key} egg={selection.egg}
          pending={update.isPending} offline={!online && ownerId !== 'demo-user'}
          error={update.error instanceof Error ? update.error.message : null}
          onClose={() => { if (!saveInFlight.current) closeEditor(selection.slot); }}
          onSave={trait => {
            if (saveInFlight.current) return;
            saveInFlight.current = true;
            update.mutate({ selected: selection, trait, savedOwner: ownerId });
          }} />
      )}
    </div>
  );
}

function EggAppearanceEditor({ egg, pending, offline, error, onSave, onClose }: {
  egg: CartonEgg;
  pending: boolean;
  offline: boolean;
  error: string | null;
  onSave: (trait?: ShellTrait) => void;
  onClose: () => void;
}) {
  const [speckled, setSpeckled] = useState(egg.trait === 'speckled' || egg.trait === 'both');
  const [bloom, setBloom] = useState(egg.trait === 'bloom' || egg.trait === 'both');
  const firstToggle = useRef<HTMLButtonElement>(null);
  useEffect(() => { firstToggle.current?.focus(); }, []);
  const trait = speckled && bloom ? 'both' : speckled ? 'speckled' : bloom ? 'bloom' : undefined;
  return (
    <form id="dashboard-egg-editor" className="dashboard-egg-editor mt-3 border p-3.5 dark:[--egg-editor-bg:#242d23]" style={editorFrameStyle} aria-label="Ändra äggets utseende"
      onKeyDown={event => { if (event.key === 'Escape' && !pending) { event.preventDefault(); onClose(); } }}
      onSubmit={event => {
        event.preventDefault();
        if (!pending && !offline) onSave(trait);
      }}>
      <div className="mb-3 flex items-center gap-3">
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center ${editorSurfaceClasses}`} style={editorSurfaceStyle}><ShellEgg shade={egg.shade} trait={trait} size={34} /></div>
        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <h3 style={editorHeadingStyle}>{egg.henName ? `Ägg från ${egg.henName}` : 'Äggets utseende'}</h3>
          <p style={editorColorStyle}>{shellColorLabel(egg.shade) ?? 'Ej färgbestämd'}</p>
        </div>
      </div>
      <div className="dashboard-egg-editor__toggles mb-3 grid grid-cols-2 gap-2">
        <button ref={firstToggle} className={`${editorButtonClasses} ${editorSurfaceClasses}`} style={editorToggleStyle} type="button" aria-pressed={speckled} disabled={pending} onClick={() => setSpeckled(value => !value)}>
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={speckled ? selectedDotStyle : editorDotStyle} aria-hidden="true" />Fläckar
        </button>
        <button type="button" className={`${editorButtonClasses} ${editorSurfaceClasses}`} style={editorToggleStyle} aria-pressed={bloom} disabled={pending} onClick={() => setBloom(value => !value)}>
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={bloom ? selectedDotStyle : editorDotStyle} aria-hidden="true" />Synlig bloom
        </button>
      </div>
      {offline && <p className="mb-3 text-[13px]" style={editorMessageStyle} role="status">Anslut till internet för att spara ändringen.</p>}
      {error && <p className="mb-3 text-[13px] text-destructive" style={editorMessageStyle} role="alert">{error}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={editorButtonClasses} style={editorButtonStyle} disabled={pending} onClick={onClose}>Avbryt</button>
        <button type="submit" className={`${editorButtonClasses} quick-egg-log__add disabled:pointer-events-none`} style={editorSaveStyle} disabled={pending || offline}>
          {pending ? <><Loader2 size={16} className="animate-spin" aria-hidden="true" />Sparar …</> : 'Spara'}
        </button>
      </div>
    </form>
  );
}
