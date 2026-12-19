import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, cleanup, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useQuery, onlineManager } from '@tanstack/react-query';
import QuickEggLogCard from '../dashboard/QuickEggLogCard';
import { todayLocal } from '@/lib/datetime';
import * as datetime from '@/lib/datetime';
import type { EggLog } from '@/lib/api';
import { loggedDaySet } from '@/lib/logStreak';

const mocks = vi.hoisted(() => ({ create: vi.fn(), update: vi.fn(), remove: vi.fn(), toast: vi.fn(), enqueue: vi.fn(), tap: vi.fn(), success: vi.fn(), owner: 'owner' }));
vi.mock('@/lib/api', () => ({ api: { createEggRecord: (...args: unknown[]) => mocks.create(...args), updateEggRecord: (...args: unknown[]) => mocks.update(...args), removeOneEgg: (...args: unknown[]) => mocks.remove(...args) } }));
vi.mock('@/lib/offlineQueue', () => ({ enqueueEggLog: (...args: unknown[]) => mocks.enqueue(...args) }));
vi.mock('@/lib/farmScope', () => ({ getUserId: async () => mocks.owner }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: mocks.owner } }) }));
vi.mock('@/hooks/use-toast', () => ({ toast: (...args: unknown[]) => mocks.toast(...args) }));
vi.mock('@/lib/haptics', () => ({ hapticTap: (...args: unknown[]) => mocks.tap(...args), hapticSuccess: (...args: unknown[]) => mocks.success(...args) }));

const hens = [
  { id: 'blanka', name: 'Blanka', hen_type: 'hen', shell_color: 'blue' },
  { id: 'greta', name: 'Greta', hen_type: 'hen', shell_color: 'green' },
  { id: 'olle', name: 'Olle', hen_type: 'rooster' },
];
const egg = (overrides: Partial<EggLog> = {}): EggLog => ({ id: 'start', client_id: null, date: todayLocal(), count: 1, user_id: 'owner', created_at: new Date().toISOString(), hen_id: null, flock_id: null, notes: null, weather: null, ...overrides });
const plus = () => screen.getByRole('button', { name: 'Logga 1 ägg' });
const displayedCount = () => screen.getByTestId('quick-egg-count').querySelector('strong')?.textContent;

function renderCard(initial: EggLog[] = [], extra: Partial<React.ComponentProps<typeof QuickEggLogCard>> = {}, entry = '/') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  client.setQueryData(['eggs'], initial);
  function Observer() {
    const { data: rows = [] } = useQuery<EggLog[]>({ queryKey: ['eggs'], queryFn: async () => client.getQueryData<EggLog[]>(['eggs']) ?? [], enabled: false });
    const today = rows.filter(row => row.date === todayLocal());
    const byHen: Record<string, number> = {};
    for (const row of today) if (row.hen_id) byHen[row.hen_id] = (byHen[row.hen_id] ?? 0) + row.count;
    return <QuickEggLogCard todayEggs={today.reduce((sum, row) => sum + row.count, 0)} todayEggEntries={today} todayEggRowIds={today.filter(row => row.user_id === mocks.owner && row.count > 0).map(row => row.id)} todayByHen={byHen} loggedToday={today.length > 0} loggedDaysCount={loggedDaySet(rows, todayLocal()).size} {...extra} />;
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
  mocks.update.mockImplementation(async (original, changes) => ({ ...original, ...changes }));
  mocks.remove.mockResolvedValue(undefined);
  mocks.enqueue.mockResolvedValue({});
});
afterEach(() => { cleanup(); onlineManager.setOnline(true); vi.restoreAllMocks(); });

describe('QuickEggLogCard', () => {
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
    expect(mocks.create).toHaveBeenNthCalledWith(1, expect.objectContaining({ hen_id: 'blanka', count: 1, shell_colors: { blue: 1 } }));
    expect(mocks.create).toHaveBeenNthCalledWith(2, expect.objectContaining({ hen_id: 'greta', count: 1, shell_colors: { green: 1 } }));
    expect(screen.getByRole('button', { name: 'Logga ett ägg från Blanka, 1 i dag' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Logga ett ägg från Greta, 2 i dag' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Olle/ })).toBeNull();
    expect(displayedCount()).toBe('3');
  });

  it('fills a second carton row and shows the remaining eggs', () => {
    renderCard([egg({ count: 14 })]);
    expect(document.querySelectorAll('.quick-egg-log__slot.is-filled')).toHaveLength(12);
    expect(screen.getByText('+2')).toBeInTheDocument();
  });

  it('lets a larger flock expand and log an initially hidden hen without leaving today', async () => {
    const flock = Array.from({ length: 8 }, (_, index) => ({
      id: `hen-${index}`, name: `Höna ${index + 1}`, hen_type: 'hen', shell_color: 'green',
    }));
    renderCard([], { hens: [...flock, { id: 'rooster', name: 'Tuppen', hen_type: 'rooster' }] });
    const list = screen.getByRole('list', { name: 'Logga ägg per höna' });
    expect(within(list).getAllByRole('button')).toHaveLength(6);
    expect(screen.queryByRole('button', { name: 'Logga ett ägg från Höna 8' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Visa alla 8 hönor' }));
    const lastHen = screen.getByRole('button', { name: 'Logga ett ägg från Höna 8' });
    expect(lastHen).toHaveAccessibleDescription('Äggfärg: Grön');
    expect(lastHen).toHaveTextContent('+1');
    fireEvent.click(lastHen);
    await waitFor(() => expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({ hen_id: 'hen-7', count: 1, shell_colors: { green: 1 } })));
    expect(await screen.findByRole('button', { name: 'Logga ett ägg från Höna 8, 1 i dag' })).toHaveTextContent('+1');
    fireEvent.click(screen.getByRole('button', { name: 'Visa färre hönor' }));
    expect(within(list).getAllByRole('button')).toHaveLength(6);
    expect(displayedCount()).toBe('1');
  });

  it('shows each saved shell color and hen on the dashboard even after the hen profile changes', () => {
    renderCard([
      egg({ id: 'brown-egg', hen_id: 'blanka', shell_colors: { dark_brown: 1 } }),
      egg({ id: 'green-egg', hen_id: 'greta', shell_colors: { green: 1 } }),
      egg({ id: 'blue-egg', shell_colors: { blue: 1 } }),
    ], { hens });
    const carton = within(screen.getByRole('group', { name: 'Dagens äggkarta' }));
    expect(carton.getByRole('button', { name: /Ägg 1 från Blanka, Mörkbrun/ }).querySelector('svg')).toHaveAttribute('fill', '#794b36');
    expect(carton.getByRole('button', { name: /Ägg 2 från Greta, Grön/ }).querySelector('svg')).toHaveAttribute('fill', '#9eaf90');
    expect(carton.getByRole('button', { name: /Ägg 3, Blå/ }).querySelector('svg')).toHaveAttribute('fill', '#a9c9ce');
    expect(displayedCount()).toBe('3');
  });

  it('adds speckles and bloom to the selected egg without changing the total or its hen', async () => {
    const original = egg({ hen_id: 'blanka', shell_colors: { blue: 1 } });
    const { client } = renderCard([original], { hens });
    fireEvent.click(screen.getByRole('button', { name: /Ägg 1 från Blanka, Blå/ }));
    const editor = within(screen.getByRole('form', { name: 'Ändra äggets utseende' }));
    fireEvent.click(editor.getByRole('button', { name: 'Fläckar' }));
    fireEvent.click(editor.getByRole('button', { name: 'Synlig bloom' }));
    fireEvent.click(editor.getByRole('button', { name: 'Spara' }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith(original, {
      date: original.date, count: 1, shell_colors: { blue: 1 }, shell_traits: { blue: { both: 1 } },
    }, 'owner'));
    expect(await screen.findByRole('button', { name: /Ägg 1 från Blanka, Blå, fläckar och synlig bloom/ })).toHaveAttribute('data-trait', 'both');
    expect(screen.queryByRole('form', { name: 'Ändra äggets utseende' })).not.toBeInTheDocument();
    expect(client.getQueryData<EggLog[]>(['eggs'])).toEqual([{ ...original, shell_traits: { blue: { both: 1 } } }]);
    expect(displayedCount()).toBe('1');
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('changes only one egg in a mixed batch and preserves other colors and observations', async () => {
    const original = egg({ count: 5, shell_colors: { blue: 3, green: 2 }, shell_traits: { blue: { both: 1 }, green: { speckled: 1 } } });
    renderCard([original]);
    fireEvent.click(screen.getAllByRole('button', { name: /Ägg \d+, Blå, ändra fläckar och bloom/ })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Synlig bloom' }));
    fireEvent.click(screen.getByRole('button', { name: 'Spara' }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith(original, {
      date: original.date, count: 5, shell_colors: { blue: 3, green: 2 },
      shell_traits: { blue: { both: 1, bloom: 1 }, green: { speckled: 1 } },
    }, 'owner'));
    await screen.findByRole('button', { name: /Ägg \d+, Blå, synlig bloom, ändra/ });
    expect(screen.getByRole('button', { name: /Ägg \d+, Grön, fläckar, ändra/ })).toBeVisible();
    expect(screen.getByRole('button', { name: /Ägg \d+, Blå, fläckar och synlig bloom, ändra/ })).toBeVisible();
    expect(displayedCount()).toBe('5');
  });

  it('opens existing markings and can remove them without creating another egg', async () => {
    const original = egg({ shell_colors: { blue: 1 }, shell_traits: { blue: { both: 1 } } });
    const { client } = renderCard([original]);
    fireEvent.click(screen.getByRole('button', { name: /Ägg 1, Blå, fläckar och synlig bloom/ }));
    const speckles = screen.getByRole('button', { name: 'Fläckar' });
    const bloom = screen.getByRole('button', { name: 'Synlig bloom' });
    expect(speckles).toHaveAttribute('aria-pressed', 'true');
    expect(bloom).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(speckles);
    fireEvent.click(bloom);
    fireEvent.click(screen.getByRole('button', { name: 'Spara' }));
    await waitFor(() => expect(client.getQueryData<EggLog[]>(['eggs'])?.[0].shell_traits).toBeNull());
    expect(screen.getByRole('button', { name: 'Ägg 1, Blå, ändra fläckar och bloom' })).toHaveAttribute('data-trait', 'plain');
    expect(displayedCount()).toBe('1');
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('cancels the appearance editor without a write or cache change', () => {
    const original = egg({ shell_colors: { green: 1 } });
    const { client } = renderCard([original]);
    fireEvent.click(screen.getByRole('button', { name: /Ägg 1, Grön/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Fläckar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Avbryt' }));
    expect(screen.queryByRole('form', { name: 'Ändra äggets utseende' })).not.toBeInTheDocument();
    expect(client.getQueryData<EggLog[]>(['eggs'])).toEqual([original]);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('makes every egg accessible when there are more than twelve', async () => {
    const original = egg({ count: 14, shell_colors: { dark_brown: 14 } });
    renderCard([original]);
    expect(screen.getByRole('button', { name: 'Föregående ägg' })).toBeDisabled();
    expect(screen.getByText('1–12 av 14')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Visa fler ägg' }));
    expect(screen.getByText('13–14 av 14')).toBeVisible();
    expect(within(screen.getByRole('group', { name: 'Dagens äggkarta' })).getAllByRole('button')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Visa fler ägg' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /Ägg 14, Mörkbrun/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Synlig bloom' }));
    fireEvent.click(screen.getByRole('button', { name: 'Spara' }));
    await screen.findByRole('button', { name: /Ägg 14, Mörkbrun, synlig bloom/ });
    expect(mocks.update).toHaveBeenCalledWith(original, expect.objectContaining({ count: 14, shell_traits: { dark_brown: { bloom: 1 } } }), 'owner');
    fireEvent.click(screen.getByRole('button', { name: 'Föregående ägg' }));
    expect(screen.getByText('1–12 av 14')).toBeVisible();
    expect(displayedCount()).toBe('14');
  });

  it('shows the captured hen color during a pending save and enables editing only after confirmation', async () => {
    let finish!: (row: EggLog) => void;
    mocks.create.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const extra = { hens: [{ id: 'blanka', name: 'Blanka', hen_type: 'hen', shell_color: 'blue' }] };
    const view = renderCard([], extra);
    fireEvent.click(screen.getByRole('button', { name: 'Logga ett ägg från Blanka' }));
    expect(screen.getByRole('button', { name: /Ägg 1 från Blanka, Blå, väntar/ })).toBeDisabled();
    extra.hens = [{ ...extra.hens[0], shell_color: 'green' }];
    view.refresh();
    expect(screen.getByRole('button', { name: /Ägg 1 från Blanka, Blå, väntar/ })).toBeDisabled();
    const record = mocks.create.mock.calls[0][0];
    expect(record.shell_colors).toEqual({ blue: 1 });
    await act(async () => finish(egg({ ...record, id: 'new-blue-egg' })));
    expect(await screen.findByRole('button', { name: /Ägg 1 från Blanka, Blå, ändra/ })).not.toBeDisabled();
    expect(displayedCount()).toBe('1');
  });

  it('retains the click-time hen color in the offline queue and blocks unsynced appearance edits', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    onlineManager.setOnline(false);
    const extra = { hens: [{ id: 'blanka', name: 'Blanka', hen_type: 'hen', shell_color: 'blue' }] };
    const view = renderCard([], extra);
    fireEvent.click(screen.getByRole('button', { name: 'Logga ett ägg från Blanka' }));
    extra.hens = [{ ...extra.hens[0], shell_color: 'green' }];
    view.refresh();
    await waitFor(() => expect(screen.getByTestId('egg-save-status')).toHaveTextContent('Sparat på enheten'));
    expect(mocks.enqueue).toHaveBeenCalledWith(expect.objectContaining({ hen_id: 'blanka', shell_colors: { blue: 1 }, count: 1 }));
    const queued = screen.getByRole('button', { name: /Ägg 1 från Blanka, Blå, väntar/ });
    expect(queued).toBeDisabled();
    fireEvent.click(queued);
    expect(screen.queryByRole('form', { name: 'Ändra äggets utseende' })).not.toBeInTheDocument();
    expect(view.client.getQueryData<EggLog[]>(['eggs'])?.[0].shell_colors).toEqual({ blue: 1 });
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('explains why an offline appearance change cannot be saved and enables saving after reconnection', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    onlineManager.setOnline(false);
    renderCard([egg({ shell_colors: { green: 1 } })]);
    fireEvent.click(screen.getByRole('button', { name: /Ägg 1, Grön/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Fläckar' }));
    expect(screen.getByText('Anslut till internet för att spara ändringen.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Spara' })).toBeDisabled();
    fireEvent.submit(screen.getByRole('form', { name: 'Ändra äggets utseende' }));
    expect(mocks.update).not.toHaveBeenCalled();
    await act(async () => { online.mockReturnValue(true); onlineManager.setOnline(true); window.dispatchEvent(new Event('online')); });
    fireEvent.click(screen.getByRole('button', { name: 'Spara' }));
    await screen.findByRole('button', { name: /Ägg 1, Grön, fläckar, ändra/ });
    expect(mocks.update).toHaveBeenCalledTimes(1);
  });

  it('locks repeated appearance submits and leaves the saved carton unchanged on failure', async () => {
    let reject!: (error: Error) => void;
    mocks.update.mockImplementation(() => new Promise((_resolve, fail) => { reject = fail; }));
    const original = egg({ shell_colors: { blue: 1 } });
    const { client } = renderCard([original]);
    fireEvent.click(screen.getByRole('button', { name: /Ägg 1, Blå/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Fläckar' }));
    const form = screen.getByRole('form', { name: 'Ändra äggets utseende' });
    act(() => { fireEvent.submit(form); fireEvent.submit(form); });
    await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: 'Sparar …' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Avbryt' })).toBeDisabled();
    await act(async () => reject(new Error('Registreringen har ändrats. Ladda om och välj ägget igen.')));
    expect(await screen.findByRole('alert')).toHaveTextContent('Registreringen har ändrats');
    expect(screen.getByRole('button', { name: 'Spara' })).not.toBeDisabled();
    expect(client.getQueryData<EggLog[]>(['eggs'])).toEqual([original]);
    expect(screen.getByRole('button', { name: 'Ägg 1, Blå, ändra fläckar och bloom' })).toHaveAttribute('data-trait', 'plain');
    expect(displayedCount()).toBe('1');
    expect(mocks.success).not.toHaveBeenCalled();
  });

  it('discards an appearance result that arrives after switching accounts', async () => {
    let finish!: (row: EggLog) => void;
    mocks.update.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const original = egg({ shell_colors: { blue: 1 } });
    const view = renderCard([original]);
    fireEvent.click(screen.getByRole('button', { name: /Ägg 1, Blå/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Fläckar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Spara' }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith(original, expect.any(Object), 'owner'));
    const nextAccount = egg({ id: 'new-account-egg', user_id: 'another-owner', shell_colors: { green: 1 } });
    await act(async () => {
      mocks.owner = 'another-owner';
      view.client.setQueryData(['eggs'], [nextAccount]);
      view.refresh();
    });
    await act(async () => finish({ ...original, shell_traits: { blue: { speckled: 1 } } }));
    expect(view.client.getQueryData<EggLog[]>(['eggs'])).toEqual([nextAccount]);
    expect(screen.queryByRole('form', { name: 'Ändra äggets utseende' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ägg 1, Grön/ })).toBeVisible();
    expect(mocks.success).not.toHaveBeenCalled();
    expect(mocks.toast).not.toHaveBeenCalledWith({ title: 'Äggets utseende är sparat' });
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
