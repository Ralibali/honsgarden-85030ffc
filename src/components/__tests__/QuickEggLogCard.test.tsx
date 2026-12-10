import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useQuery, onlineManager } from '@tanstack/react-query';
import QuickEggLogCard from '../dashboard/QuickEggLogCard';
import { todayLocal } from '@/lib/datetime';
import * as datetime from '@/lib/datetime';
import type { EggLog } from '@/lib/api';
import { loggedDaySet } from '@/lib/logStreak';

const mocks = vi.hoisted(() => ({ create: vi.fn(), remove: vi.fn(), toast: vi.fn(), enqueue: vi.fn(), tap: vi.fn(), success: vi.fn(), owner: 'owner' }));
vi.mock('@/lib/api', () => ({ api: { createEggRecord: (...args: unknown[]) => mocks.create(...args), removeOneEgg: (...args: unknown[]) => mocks.remove(...args) } }));
vi.mock('@/lib/offlineQueue', () => ({ enqueueEggLog: (...args: unknown[]) => mocks.enqueue(...args) }));
vi.mock('@/lib/farmScope', () => ({ getUserId: async () => mocks.owner }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: mocks.owner } }) }));
vi.mock('@/hooks/use-toast', () => ({ toast: (...args: unknown[]) => mocks.toast(...args) }));
vi.mock('@/lib/haptics', () => ({ hapticTap: (...args: unknown[]) => mocks.tap(...args), hapticSuccess: (...args: unknown[]) => mocks.success(...args) }));

const hens = [
  { id: 'blanka', name: 'Blanka', hen_type: 'hen' },
  { id: 'greta', name: 'Greta', hen_type: 'hen' },
  { id: 'olle', name: 'Olle', hen_type: 'rooster' },
];
const egg = (overrides: Partial<EggLog> = {}): EggLog => ({ id: 'start', client_id: null, date: todayLocal(), count: 1, user_id: 'owner', created_at: new Date().toISOString(), hen_id: null, flock_id: null, notes: null, weather: null, ...overrides });
const plus = () => screen.getByRole('button', { name: '+1 ägg – logga ett ägg idag' });
const displayedCount = () => screen.getByTestId('quick-egg-count').querySelector('strong')?.textContent;

function renderCard(initial: EggLog[] = [], extra: Partial<React.ComponentProps<typeof QuickEggLogCard>> = {}, entry = '/') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  client.setQueryData(['eggs'], initial);
  function Observer() {
    const { data: rows = [] } = useQuery<EggLog[]>({ queryKey: ['eggs'], queryFn: async () => client.getQueryData<EggLog[]>(['eggs']) ?? [], enabled: false });
    const today = rows.filter(row => row.date === todayLocal());
    const byHen: Record<string, number> = {};
    for (const row of today) if (row.hen_id) byHen[row.hen_id] = (byHen[row.hen_id] ?? 0) + row.count;
    return <QuickEggLogCard todayEggs={today.reduce((sum, row) => sum + row.count, 0)} todayEggRowIds={today.filter(row => row.user_id === mocks.owner && row.count > 0).map(row => row.id)} todayByHen={byHen} loggedToday={today.length > 0} loggedDaysCount={loggedDaySet(rows, todayLocal()).size} {...extra} />;
  }
  const view = () => <MemoryRouter initialEntries={[entry]}><QueryClientProvider client={client}><Observer /></QueryClientProvider></MemoryRouter>;
  const result = render(view());
  return { ...result, client, refresh: () => result.rerender(view()) };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.owner = 'owner';
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
  onlineManager.setOnline(true);
  mocks.create.mockImplementation(async record => egg({ ...record, id: `saved-${record.client_id}` }));
  mocks.remove.mockResolvedValue(undefined);
  mocks.enqueue.mockResolvedValue({});
});
afterEach(() => { cleanup(); onlineManager.setOnline(true); vi.restoreAllMocks(); });

describe('QuickEggLogCard', () => {
  it('skiljer snabbregistrering av ett ägg från formuläret för ett helt plock', () => {
    renderCard();
    expect(plus()).toHaveTextContent('+1 ägg');
    const formLink = screen.getByRole('link', { name: 'Ange antal' });
    expect(formLink).toHaveAttribute('href', '/app/eggs?log=1');
    fireEvent.click(formLink);
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.enqueue).not.toHaveBeenCalled();
  });

  it('behåller provhandlingen i demon utan länkar till verklig äggregistrering eller historik', async () => {
    renderCard([], { demo: true }, '/demo');
    expect(screen.queryByRole('link', { name: 'Ange antal' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Historik' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Logga en annan dag' })).not.toBeInTheDocument();
    fireEvent.click(plus());
    await screen.findByTestId('egg-next-step');
    expect(displayedCount()).toBe('1');
    expect(screen.getByRole('link', { name: 'Prova dagboken' })).toHaveAttribute('href', '/demo?view=diary');
  });

  it('behåller delningskällan när provflocken leder vidare till dagboken', async () => {
    renderCard([], { demo: true }, '/demo?source=month_recap_share');
    fireEvent.click(plus());
    await screen.findByTestId('egg-next-step');
    expect(screen.getByRole('link', { name: 'Prova dagboken' })).toHaveAttribute('href', '/demo?view=diary&source=month_recap_share');
    expect(screen.getByTestId('egg-next-step')).toHaveTextContent('exempeldata');
  });

  it('saves today with an idempotency key and confirms only after persistence', async () => {
    let finish!: (value: EggLog) => void;
    mocks.create.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const { client } = renderCard([egg({ count: 2 })]);
    fireEvent.click(plus());
    expect(displayedCount()).toBe('3');
    expect(screen.getByTestId('egg-save-status')).toHaveTextContent('Sparar');
    expect(mocks.success).not.toHaveBeenCalled();
    expect(screen.queryByTestId('egg-next-step')).not.toBeInTheDocument();
    const record = mocks.create.mock.calls[0][0];
    expect(record).toMatchObject({ date: todayLocal(), count: 1, expected_user_id: 'owner', analytics_source: 'quick_log_card', client_id: expect.any(String) });
    await act(async () => finish(egg({ ...record, id: 'new' })));
    await waitFor(() => expect(screen.getByTestId('egg-save-status')).toHaveTextContent('3 ägg i dag · sparat'));
    expect(client.getQueryData<EggLog[]>(['eggs'])).toHaveLength(2);
    expect(mocks.success).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('egg-next-step')).toHaveTextContent('Din första dag är registrerad');
    expect(screen.getByRole('link', { name: 'Skriv en rad i dagboken' })).toHaveAttribute('href', '/app/dagbok');
  });

  it('retains fast taps when replies arrive in another order and a farm member also logs', async () => {
    const waiting: { record: Record<string, unknown>; resolve: (value: EggLog) => void }[] = [];
    mocks.create.mockImplementation(record => new Promise(resolve => waiting.push({ record, resolve })));
    const { client } = renderCard([egg({ count: 2 })]);
    for (let i = 0; i < 3; i++) fireEvent.click(plus());
    expect(plus()).not.toBeDisabled();
    expect(displayedCount()).toBe('5');
    expect(new Set(waiting.map(item => item.record.client_id)).size).toBe(3);
    await act(async () => waiting[2].resolve(egg({ ...waiting[2].record, id: 'third' })));
    await waitFor(() => expect(displayedCount()).toBe('5'));
    await act(async () => client.setQueryData<EggLog[]>(['eggs'], old => [egg({ id: 'peer', user_id: 'another-member' }), ...old!]));
    await waitFor(() => expect(displayedCount()).toBe('6'));
    await act(async () => {
      waiting[1].resolve(egg({ ...waiting[1].record, id: 'second' }));
      waiting[0].resolve(egg({ ...waiting[0].record, id: 'first' }));
    });
    await waitFor(() => expect(screen.getByTestId('egg-save-status')).toHaveTextContent('6 ägg i dag · sparat'));
    expect(client.getQueryData<EggLog[]>(['eggs'])?.reduce((sum, row) => sum + row.count, 0)).toBe(6);
    expect(screen.getByTestId('egg-next-step')).toHaveTextContent('Din första dag är registrerad');
  });

  it('preserves hen attribution and excludes roosters', async () => {
    renderCard([egg({ hen_id: 'greta' })], { hens });
    fireEvent.click(screen.getByRole('button', { name: 'Logga ett ägg från Blanka' }));
    fireEvent.click(screen.getByRole('button', { name: 'Logga ett ägg från Greta, 1 i dag' }));
    await waitFor(() => expect(screen.getByTestId('egg-save-status')).toHaveTextContent('sparat'));
    expect(mocks.create).toHaveBeenNthCalledWith(1, expect.objectContaining({ hen_id: 'blanka', count: 1 }));
    expect(screen.getByRole('button', { name: 'Logga ett ägg från Blanka, 1 i dag' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Logga ett ägg från Greta, 2 i dag' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Olle/ })).toBeNull();
    expect(displayedCount()).toBe('3');
  });

  it('visar hela dagens registrerade antal även när plocket är stort', () => {
    renderCard([egg({ count: 14 })]);
    expect(displayedCount()).toBe('14');
    expect(screen.getByTestId('quick-egg-count')).toHaveTextContent('14ägg idag');
  });

  it('skiljer en oregistrerad dag från en registrerad äggfri dag', () => {
    const { unmount } = renderCard([], { allowZeroDay: true });
    expect(screen.getByTestId('egg-save-status')).toHaveTextContent('Inte registrerat idag');
    expect(screen.getByRole('button', { name: 'Inga ägg idag' })).toBeInTheDocument();
    unmount();

    renderCard([egg({ count: 0 })], { allowZeroDay: true });
    expect(displayedCount()).toBe('0');
    expect(screen.getByTestId('egg-save-status')).toHaveTextContent('Äggfri dag registrerad');
    expect(screen.queryByRole('button', { name: 'Inga ägg idag' })).not.toBeInTheDocument();
  });

  it('rolls back a rejected save and never signals success', async () => {
    mocks.create.mockRejectedValue(new Error('behörighet saknas'));
    renderCard([egg()]);
    fireEvent.click(plus());
    expect(displayedCount()).toBe('2');
    await waitFor(() => expect(displayedCount()).toBe('1'));
    expect(screen.getByTestId('egg-save-status')).toHaveTextContent('Sparandet misslyckades');
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ description: 'behörighet saknas', variant: 'destructive' }));
    expect(mocks.success).not.toHaveBeenCalled();
    expect(screen.queryByTestId('egg-next-step')).not.toBeInTheDocument();
  });

  it('persists an egg-free day offline without pausing the mutation', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    onlineManager.setOnline(false);
    const { client } = renderCard([], { allowZeroDay: true });
    fireEvent.click(screen.getByRole('button', { name: 'Inga ägg idag' }));
    await waitFor(() => expect(mocks.enqueue).toHaveBeenCalledWith(expect.objectContaining({ count: 0, date: todayLocal(), user_id: 'owner' })));
    await waitFor(() => expect(screen.getByTestId('egg-save-status')).toHaveTextContent('Sparat på enheten'));
    expect(client.getQueryData<EggLog[]>(['eggs'])).toHaveLength(1);
    expect(mocks.create).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Inga ägg idag' })).toBeNull();
    expect(screen.getByTestId('egg-next-step')).toHaveTextContent('Din första dag är registrerad');
  });

  it('keeps only one cached row when an uncertain server save is queued offline', async () => {
    const { client } = renderCard();
    mocks.create.mockImplementation(async record => {
      client.setQueryData(['eggs'], [egg({ ...record, id: 'accepted-remotely' })]);
      throw new Error('Failed to fetch');
    });
    fireEvent.click(plus());
    await waitFor(() => expect(screen.getByTestId('egg-save-status')).toHaveTextContent('1 ägg i dag · sparat'));
    expect(displayedCount()).toBe('1');
    expect(client.getQueryData<EggLog[]>(['eggs'])).toHaveLength(1);
    expect(mocks.enqueue.mock.calls[0][0].client_id).toBe(mocks.create.mock.calls[0][0].client_id);
  });

  it('reports a local storage failure without keeping the optimistic egg', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    mocks.enqueue.mockRejectedValue(new Error('Lagringsutrymmet är fullt'));
    const { client } = renderCard();
    fireEvent.click(plus());
    await waitFor(() => expect(screen.getByTestId('egg-save-status')).toHaveTextContent('Sparandet misslyckades'));
    expect(displayedCount()).toBe('0');
    expect(client.getQueryData<EggLog[]>(['eggs'])).toHaveLength(0);
    expect(mocks.success).not.toHaveBeenCalled();
  });

  it('blocks corrections until saves are confirmed and excludes local-only rows', () => {
    mocks.create.mockReturnValue(new Promise(() => {}));
    renderCard([egg({ id: 'pending-local' })]);
    expect(screen.getByRole('button', { name: 'Ta bort ett ägg' })).toBeDisabled();
    fireEvent.click(plus());
    expect(screen.getByRole('button', { name: 'Ta bort ett ägg' })).toBeDisabled();
  });

  it('corrects the supplied latest saved row', async () => {
    renderCard([egg({ id: 'latest', count: 3 }), egg({ id: 'older' })]);
    fireEvent.click(screen.getByRole('button', { name: 'Ta bort ett ägg' }));
    await waitFor(() => expect(mocks.remove).toHaveBeenCalledWith('latest'));
  });

  it('explains an offline correction immediately and releases the button', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    onlineManager.setOnline(false);
    renderCard([egg()]);
    const minus = screen.getByRole('button', { name: 'Ta bort ett ägg' });
    fireEvent.click(minus);
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ description: 'Synka loggningarna innan du korrigerar antalet.' })));
    await waitFor(() => expect(minus).not.toBeDisabled());
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it('discards late cache writes when the signed-in owner changes', async () => {
    let finish!: (row: EggLog) => void;
    mocks.create.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const view = renderCard();
    fireEvent.click(plus());
    mocks.owner = 'another-owner';
    view.refresh();
    await act(async () => finish(egg({ id: 'old-owners-row' })));
    expect(view.client.getQueryData<EggLog[]>(['eggs'])).toEqual([]);
    expect(displayedCount()).toBe('0');
  });
  it('keeps new-day taps when yesterday’s save completes after midnight', async () => {
    const today = vi.spyOn(datetime, 'todayLocal').mockReturnValue('2026-12-05');
    const waiting: { record: Record<string, unknown>; resolve: (value: EggLog) => void }[] = [];
    mocks.create.mockImplementation(record => new Promise(resolve => waiting.push({ record, resolve })));
    const view = renderCard([egg({ count: 2 })]);
    fireEvent.click(plus());
    today.mockReturnValue('2026-12-06');
    view.refresh();
    expect(displayedCount()).toBe('0');
    fireEvent.click(plus());
    expect(displayedCount()).toBe('1');
    await act(async () => waiting[0].resolve(egg({ ...waiting[0].record, id: 'yesterday' })));
    expect(displayedCount()).toBe('1');
    expect(screen.getByTestId('egg-save-status')).toHaveTextContent('Sparar');
    await act(async () => waiting[1].resolve(egg({ ...waiting[1].record, id: 'today' })));
    await waitFor(() => expect(screen.getByTestId('egg-save-status')).toHaveTextContent('1 ägg i dag · sparat'));
    expect(waiting.map(item => item.record.date)).toEqual(['2026-12-05', '2026-12-06']);
  });

  it('hands a queued row over to the server without double-counting or a stale sync message', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const view = renderCard();
    fireEvent.click(plus());
    await waitFor(() => expect(screen.getByTestId('egg-save-status')).toHaveTextContent('Sparat på enheten'));
    const local = view.client.getQueryData<EggLog[]>(['eggs'])![0];
    await act(async () => view.client.setQueryData(['eggs'], [{ ...local, id: 'server-row', pending: false }]));
    await waitFor(() => expect(screen.getByTestId('egg-save-status')).toHaveTextContent('1 ägg i dag · sparat'));
    expect(displayedCount()).toBe('1');
  });

  it.each(['owner', 'another-owner'])('checks the %s session after leaving the card before a late result', async (nextOwner) => {
    let finish!: (row: EggLog) => void;
    mocks.create.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const view = renderCard();
    fireEvent.click(plus());
    view.unmount();
    mocks.owner = nextOwner;
    await act(async () => finish(egg({ id: 'late-row' })));
    expect(view.client.getQueryData<EggLog[]>(['eggs'])).toHaveLength(nextOwner === 'owner' ? 1 : 0);
  });

  it.each(['minus', 'zero'])('locks %s synchronously for two clicks in the same browser turn and releases on failure', async (action) => {
    const request = action === 'minus' ? mocks.remove : mocks.create;
    const failures: ((error: Error) => void)[] = [];
    request.mockImplementation(() => new Promise((_resolve, reject) => failures.push(reject)));
    renderCard(action === 'minus' ? [egg({ count: 2 })] : [], { allowZeroDay: true });
    const button = screen.getByRole('button', { name: action === 'minus' ? 'Ta bort ett ägg' : 'Inga ägg idag' });
    act(() => {
      fireEvent.click(button);
      fireEvent.click(button);
    });
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    expect(button).toBeDisabled();
    await act(async () => failures[0](new Error('behörighet saknas')));
    await waitFor(() => expect(button).not.toBeDisabled());
    fireEvent.click(button);
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    await act(async () => failures[1](new Error('behörighet saknas')));
  });

});
