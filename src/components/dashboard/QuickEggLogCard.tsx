import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import { getUserId } from '@/lib/farmScope';
import { Plus, Minus, Loader2, Check } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { api, type EggLog } from '@/lib/api';
import { toast } from '@/hooks/use-toast';
import { hapticTap, hapticSuccess } from '@/lib/haptics';
import { todayLocal } from '@/lib/datetime';
import { useAuth } from '@/hooks/useAuth';
import { saveEggLog } from '@/lib/saveEggLog';
import { eggLogReceipt } from '@/lib/eggLogReceipt';
import { invalidateEggQueries } from '@/lib/eggQueryCache';
import { ShellEgg } from '@/components/eggs/ShellEgg';
import { shellColors } from '@/lib/eggColors';
import { DashboardEggCarton } from './DashboardEggCarton';
import './quick-egg-log.css';

export interface FlockHen {
  id: string;
  name: string;
  image_url?: string | null;
  hen_type?: string | null;
  shell_color?: string | null;
}

interface Props {
  todayEggs: number;
  /** Egna positiva registreringar, senast först. Lokala rader får ha pending-id. */
  todayEggRowIds: string[];
  todayEggEntries: EggLog[];
  loggedToday?: boolean;
  loggedDaysCount?: number;
  demo?: boolean;
  allowZeroDay?: boolean;
  hens?: FlockHen[];
  todayByHen?: Record<string, number>;
  yesterdayEggs?: number;
  streak?: number;
}

interface LocalEgg {
  operationId: number;
  date: string;
  henId?: string;
  /** Satt efter varaktig lagring. Props kan då identifiera och ta över exakt denna rad. */
  rowId?: string;
  shellColor?: string;
  savedEntry?: EggLog;
}

type SaveNotice = 'saved' | 'offline' | 'error' | null;
const REFRESH_DELAY_MS = 1200;
const NO_HEN_COUNTS: Record<string, number> = {};

export default function QuickEggLogCard({
  todayEggs,
  todayEggRowIds,
  todayEggEntries,
  loggedToday = todayEggs > 0,
  loggedDaysCount = 0,
  demo = false,
  allowZeroDay = false,
  hens = [],
  todayByHen = NO_HEN_COUNTS,
  yesterdayEggs,
}: Props) {
  const queryClient = useQueryClient();
  const location = useLocation();
  const demoDiaryLink = new URLSearchParams(location.search).get('source') === 'month_recap_share'
    ? '/demo?view=diary&source=month_recap_share' : '/demo?view=diary';
  const { user } = useAuth();
  const ownerId = user?.id;
  const activeOwner = useRef(ownerId);
  const mounted = useRef(true);
  activeOwner.current = ownerId;
  const date = todayLocal();
  const [localEggs, setLocalEggs] = useState<LocalEgg[]>([]);
  const [saveNotice, setSaveNotice] = useState<SaveNotice>(null);
  const [zeroRecorded, setZeroRecorded] = useState<string | null>(null);
  const [showAllHens, setShowAllHens] = useState(false);
  const henListId = useId();
  const nextOperation = useRef(0);
  const correctionInFlight = useRef(false);
  const refreshTimer = useRef<number | null>(null);

  const receivedIds = new Set(todayEggRowIds);
  const localToday = localEggs.filter(egg => egg.date === date);
  const unreceived = localToday.filter(egg => !egg.rowId || !receivedIds.has(egg.rowId));
  const pending = localToday.filter(egg => !egg.rowId).length;
  const count = todayEggs + unreceived.length;
  const localByHen: Record<string, number> = {};
  for (const egg of unreceived) {
    if (egg.henId) localByHen[egg.henId] = (localByHen[egg.henId] ?? 0) + 1;
  }

  // Rader kvitteras med identitet, så en annan gårdsmedlems ägg aldrig
  // förbrukar den lokala räknaren och en cacheuppdatering aldrig räknas två gånger.
  useEffect(() => {
    setLocalEggs(current => {
      const remaining = current.filter(egg => !egg.rowId || (egg.date === date && !todayEggRowIds.includes(egg.rowId)));
      return remaining.length === current.length ? current : remaining;
    });
  }, [todayEggRowIds, date, localEggs]);

  useEffect(() => {
    mounted.current = true;
    setLocalEggs([]);
    setSaveNotice(null);
    setZeroRecorded(null);
    setShowAllHens(false);
    return () => {
      mounted.current = false;
      if (refreshTimer.current) window.clearTimeout(refreshTimer.current);
    };
  }, [ownerId]);

  useEffect(() => setSaveNotice(null), [date]);

  useEffect(() => {
    if (pending === 0 && (saveNotice === 'saved' || saveNotice === 'offline')) hapticSuccess();
  }, [pending, saveNotice]);

  const scheduleRefresh = () => {
    if (refreshTimer.current) window.clearTimeout(refreshTimer.current);
    refreshTimer.current = window.setTimeout(() => {
      refreshTimer.current = null;
      if (activeOwner.current === ownerId) void invalidateEggQueries(queryClient);
    }, REFRESH_DELAY_MS);
  };

  async function persist(countToSave: number, entryDate: string, henId?: string, shellColor?: string) {
    // Capture the hen's color now, so an offline retry keeps the original shade.
    const entry = {
      date: entryDate, count: countToSave, analytics_source: 'quick_log_card' as const,
      ...(henId ? { hen_id: henId } : {}),
      ...(shellColor && countToSave > 0 ? { shell_colors: { [shellColor]: countToSave } } : {}),
    };
    const result = await saveEggLog(ownerId, entry, api.createEggRecord);
    const offline = '__offline' in result;
    const row: EggLog & { pending?: boolean } = offline ? {
      ...entry,
      id: `pending-${result.client_id}`,
      client_id: result.client_id,
      user_id: ownerId!,
      created_at: new Date().toISOString(),
      hen_id: henId ?? null,
      flock_id: null,
      notes: null,
      weather: null,
      pending: true,
    } : result;
    if (!row?.id) throw new Error('Registreringen kunde inte bekräftas. Ladda om och kontrollera antalet.');
    let rowId = row.id;
    if (activeOwner.current !== ownerId) return { rowId, row, offline, ownerId, date: entryDate };
    await queryClient.cancelQueries({ queryKey: ['eggs'] });
    const sessionOwner = mounted.current || ownerId === 'demo-user' ? activeOwner.current : await getUserId().catch(() => undefined);
    if (sessionOwner !== ownerId || activeOwner.current !== ownerId) return { rowId, row, offline, ownerId, date: entryDate };
    queryClient.setQueryData<EggLog[]>(['eggs'], old => {
      const existing = old?.find(egg => egg.id === row.id || (row.client_id && egg.client_id === row.client_id));
      if (existing) {
        rowId = existing.id;
        return old;
      }
      if (!old && !offline) return old;
      return [row, ...(old ?? [])];
    });
    if (!offline) scheduleRefresh();
    return { rowId, row, offline, ownerId, date: entryDate };
  }

  const logEgg = (henId?: string) => {
    hapticTap();
    const operationId = ++nextOperation.current;
    const entryDate = todayLocal();
    const shellColor = henId ? (hens.find(hen => hen.id === henId)?.shell_color || 'unknown') : undefined;
    setLocalEggs(current => [...current, { operationId, date: entryDate, henId, shellColor }]);
    setSaveNotice(null);
    void persist(1, entryDate, henId, shellColor).then(({ rowId, row, offline }) => {
      if (activeOwner.current !== ownerId) return;
      setLocalEggs(current => current.map(egg => egg.operationId === operationId ? { ...egg, rowId, savedEntry: row } : egg));
      if (entryDate === todayLocal()) setSaveNotice(offline ? 'offline' : 'saved');
    }).catch((error: Error) => {
      if (activeOwner.current !== ownerId) return;
      setLocalEggs(current => current.filter(egg => egg.operationId !== operationId));
      if (entryDate === todayLocal()) setSaveNotice('error');
      toast({ title: 'Kunde inte spara ägget', description: error.message, variant: 'destructive' });
    });
  };

  const logZero = useMutation({
    networkMode: 'always',
    mutationFn: (entryDate: string) => persist(0, entryDate),
    onMutate: () => { setSaveNotice(null); return { ownerId }; },
    onSuccess: ({ offline, ownerId: savedOwner }, entryDate) => {
      if (activeOwner.current !== savedOwner) return;
      setZeroRecorded(entryDate);
      if (entryDate === todayLocal()) setSaveNotice(offline ? 'offline' : 'saved');
      toast(eggLogReceipt(0, entryDate, offline));
    },
    onError: (error: Error, entryDate, context) => {
      if (activeOwner.current !== context?.ownerId) return;
      if (entryDate === todayLocal()) setSaveNotice('error');
      toast({ title: 'Kunde inte spara kontrollen', description: error.message, variant: 'destructive' });
    },
    onSettled: () => { correctionInFlight.current = false; },
  });

  const removeOne = useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      const lastId = todayEggRowIds.find(id => !/^(pending|temp)-/.test(id));
      if (!lastId || !navigator.onLine) throw new Error('Synka loggningarna innan du korrigerar antalet.');
      await api.removeOneEgg(lastId);
    },
    onMutate: () => setSaveNotice(null),
    onSuccess: async () => {
      if (activeOwner.current !== ownerId) return;
      toast({ title: 'Ett ägg borttaget' });
      await invalidateEggQueries(queryClient);
    },
    onError: (error: Error) => toast({ title: 'Kunde inte ändra antalet', description: error.message, variant: 'destructive' }),
    onSettled: () => { correctionInFlight.current = false; },
  });

  const busy = logZero.isPending || removeOne.isPending;
  const disableMinus = busy || unreceived.length > 0 || todayEggs === 0 || !todayEggRowIds.some(id => !/^(pending|temp)-/.test(id));
  const recorded = loggedToday || zeroRecorded === date;
  const cartonEntries: EggLog[] = [
    ...unreceived.map(egg => egg.savedEntry ?? {
      id: `temp-${egg.operationId}`, user_id: ownerId ?? '', client_id: null,
      date: egg.date, count: 1, hen_id: egg.henId ?? null,
      shell_colors: egg.shellColor ? { [egg.shellColor]: 1 } : null,
      flock_id: null, notes: null, weather: null, created_at: '',
    }),
    ...todayEggEntries.filter(egg => egg.date === date),
  ];
  const layingHens = hens.filter(hen => hen.hen_type !== 'rooster');
  let status = yesterdayEggs === undefined ? '' : `${yesterdayEggs} ägg i går`;
  if (recorded && count === 0) status = 'Äggfri dag registrerad';
  if (saveNotice === 'saved') status = count > 0 ? `${count} ägg i dag · sparat` : 'Äggfri dag registrerad';
  if (saveNotice === 'offline') {
    const queuedHere = queryClient.getQueryData<EggLog[]>(['eggs'])?.some(egg => egg.date === date && egg.user_id === ownerId && egg.id.startsWith('pending-'));
    status = queuedHere ? 'Sparat på enheten · väntar på synk' : `${count} ägg i dag · sparat`;
  }
  if (saveNotice === 'error') status = 'Sparandet misslyckades';
  if (pending > 0 || logZero.isPending) status = 'Sparar …';
  if (removeOne.isPending) status = 'Uppdaterar antalet …';
  const savedHere = pending === 0 && !busy && (saveNotice === 'saved' || saveNotice === 'offline');
  // Props tar över den nya dagen när cacheuppdateringen kommer. Flera snabba
  // registreringar samma dag får aldrig ge flera framstegsdagar.
  const progressDays = Math.max(1, loggedDaysCount + (savedHere && !loggedToday ? 1 : 0));

  return (
    <section className="quick-egg-log" aria-labelledby="quick-eggs-heading">
      <header className="quick-egg-log__header">
        <h2 id="quick-eggs-heading">Dagens ägg</h2>
        <Link to="/app/eggs">Historik</Link>
      </header>
      <div className="quick-egg-log__controls">
        <div className="quick-egg-log__count" aria-live="polite" aria-atomic="true" data-testid="quick-egg-count">
          <strong>{count}</strong><span>ägg</span>
        </div>
        <button type="button" className="quick-egg-log__minus" aria-label="Ta bort ett ägg" disabled={disableMinus}
          onClick={() => {
            if (correctionInFlight.current) return;
            correctionInFlight.current = true;
            hapticTap();
            removeOne.mutate();
          }}>
          {removeOne.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Minus aria-hidden="true" />}
        </button>
        <button type="button" className="quick-egg-log__add" onClick={() => logEgg()} aria-label="Logga 1 ägg">
          <Plus aria-hidden="true" /><span>1 ägg</span>
        </button>
      </div>
      <DashboardEggCarton key={`${ownerId}-${date}`} entries={cartonEntries} hens={hens} ownerId={ownerId} date={date} busy={busy} />
      {layingHens.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-semibold">Logga per höna</p>
          <ul id={henListId} className="quick-egg-log__hens" aria-label="Logga ägg per höna">
            {(showAllHens ? layingHens : layingHens.slice(0, 6)).map(hen => {
              const laid = (todayByHen[hen.id] ?? 0) + (localByHen[hen.id] ?? 0);
              const colorLabel = shellColors.find(([key]) => key === hen.shell_color)?.[1] ?? 'Ej färgbestämd';
              return (
                <li key={hen.id}>
                  <button type="button" onClick={() => logEgg(hen.id)} aria-label={`Logga ett ägg från ${hen.name}${laid > 0 ? `, ${laid} i dag` : ''}`} aria-describedby={`${henListId}-${hen.id}-color`}>
                    <ShellEgg shade={hen.shell_color || 'unknown'} size={24} />
                    <span className="min-w-0 flex-1 text-left">
                      <span className="block break-words">{hen.name}</span>
                      <small className="block text-xs opacity-70">{laid} idag</small>
                    </span>
                    <span id={`${henListId}-${hen.id}-color`} className="sr-only">Äggfärg: {colorLabel}</span>
                    <span className="quick-egg-log__hen-count" aria-hidden="true">+1</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {layingHens.length > 6 && (
            <button type="button" className="inline-flex min-h-11 items-center text-sm underline underline-offset-4" aria-expanded={showAllHens} aria-controls={henListId} onClick={() => setShowAllHens(value => !value)}>
              {showAllHens ? 'Visa färre hönor' : `Visa alla ${layingHens.length} hönor`}
            </button>
          )}
        </div>
      )}
      <p className="quick-egg-log__status" role="status" aria-atomic="true" data-testid="egg-save-status">
        {pending === 0 && saveNotice && saveNotice !== 'error' && <Check size={15} aria-hidden="true" />}{status}
      </p>
      {savedHere && (
        <div className="mb-3 border-t pt-3 text-[13px] leading-relaxed" data-testid="egg-next-step">
          <p className="m-0 text-muted-foreground">{demo
            ? 'Det här är exempeldata. Din egen flock får en egen historik.'
            : progressDays === 1
              ? 'Din första dag är registrerad. Fortsätt här nästa gång du kontrollerar flocken.'
              : `${progressDays} dagar har en registrering. Även dagar med 0 ägg räknas.`}</p>
          <Link className="inline-flex min-h-11 items-center underline underline-offset-4" to={demo ? demoDiaryLink : '/app/dagbok'}>
            {demo ? 'Prova dagboken' : 'Skriv en rad i dagboken'}
          </Link>
        </div>
      )}
      <footer className="quick-egg-log__footer">
        {allowZeroDay && count === 0 && !recorded && (
          <button type="button" disabled={busy} onClick={() => {
            if (correctionInFlight.current) return;
            correctionInFlight.current = true;
            hapticTap();
            logZero.mutate(todayLocal());
          }}>Inga ägg idag</button>
        )}
        <Link to="/app/eggs?log=1">Logga en annan dag</Link>
      </footer>
    </section>
  );
}
