import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Eggs from '@/pages/Eggs';
import type { EggLog } from '@/lib/api';
import { toast } from '@/hooks/use-toast';
import { enqueueEggLog } from '@/lib/offlineQueue';

const mocks = vi.hoisted(() => ({ getEggs: vi.fn(), getHens: vi.fn(), update: vi.fn(), create: vi.fn() }));
vi.mock('@/lib/api', () => ({ api: {
  getEggs: mocks.getEggs, updateEggRecord: mocks.update, createEggRecord: mocks.create,
  fetchEggLogWeatherSnapshot: async () => null,
  getHens: mocks.getHens, getFlocks: async () => [], getFeedRecords: async () => [], getTransactions: async () => [], getDailyChores: async () => [],
} }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'owner' } }) }));
vi.mock('@/hooks/useActiveKarens', () => ({ useActiveKarens: () => ({ data: [] }) }));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }));
vi.mock('@/lib/offlineQueue', () => ({ enqueueEggLog: vi.fn() }));
vi.mock('@/lib/personalRecords', () => ({ checkPersonalRecords: () => [], recordLabel: vi.fn() }));
vi.mock('@/components/PersonalRecordToast', () => ({ PersonalRecordToast: () => null }));

const original = { id: 'original', date: '2026-08-01', count: 8, hen_id: 'hen', flock_id: 'flock', notes: 'Original note', user_id: 'owner', created_at: '', weather: null, client_id: null } as EggLog;
let rows: EggLog[];
beforeEach(() => {
  vi.clearAllMocks();
  rows = [{ ...original }];
  mocks.getHens.mockResolvedValue([]);
  mocks.getEggs.mockImplementation(async () => rows);
  mocks.update.mockImplementation(async (entry, changes) => {
    const saved = { ...entry, ...changes };
    rows = rows.map((row) => row.id === entry.id ? saved : row);
    return saved;
  });
  mocks.create.mockImplementation(async (data) => {
    const saved = { ...original, ...data, id: 'new' };
    rows = [...rows, saved];
    return saved;
  });
});

function mount(path = '/app/eggs', client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })) {
  render(<MemoryRouter initialEntries={[path]}><QueryClientProvider client={client}><Eggs /></QueryClientProvider></MemoryRouter>);
  return client;
}

describe('egg book history flow', () => {
  it('records a mixed twelve-egg collection with one save', async () => {
    mount('/app/eggs?log=1');
    fireEvent.click(await screen.findByRole('button', {name:'Ange antal per äggfärg'}));
    for (const [label,value] of [['Mörkbrun','4'],['Grön','3'],['Blå','4'],['Beige','1']]) {
      fireEvent.change(screen.getByRole('spinbutton',{name:label}),{target:{value}});
    }
    expect(screen.getByText('Totalt 12 ägg')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Spara 12 ägg'}));
    await waitFor(()=>expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({count:12,shell_colors:{dark_brown:4,green:3,blue:4,beige:1}})));
    expect(mocks.create).toHaveBeenCalledTimes(1);
  });

  it('refreshes the hen picker after restoring a recent snapshot from before a hen was added', async () => {
    const client = new QueryClient();
    client.setQueryData(['hens'], []);
    mocks.getHens.mockResolvedValue([{ id: 'hen', name: 'Vera', is_active: true, hen_type: 'hen', shell_color: 'blue' }]);
    mount('/app/eggs?log=1', client);
    expect(await screen.findByRole('combobox')).toBeVisible();
    expect(client.getQueryData(['hens'])).toMatchObject([{ name: 'Vera', shell_color: 'blue' }]);
  });

  it('adds eggs with the colored symbols and marks existing eggs without increasing the total', async () => {
    mount('/app/eggs?log=1');
    fireEvent.change(await screen.findByLabelText('Antal ägg', { exact: true }), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ange antal per äggfärg' }));
    const addBlue = screen.getByRole('button', { name: 'Lägg till ett ägg · Blå' });
    fireEvent.click(addBlue);
    fireEvent.click(addBlue);
    expect(screen.getByLabelText('Blå', { exact: true })).toHaveValue(2);
    expect(screen.getByLabelText('Ej färgbestämd', { exact: true })).toHaveValue(null);
    fireEvent.click(screen.getByRole('button', { name: 'Bloom och spräcklighet' }));
    const markBoth = screen.getByRole('button', { name: 'Markera ett ägg · Blå · Båda egenskaperna' });
    fireEvent.click(markBoth);
    fireEvent.click(markBoth);
    expect(markBoth).toBeDisabled();
    expect(screen.getByLabelText('Båda egenskaperna', { exact: true })).toHaveValue(2);
    fireEvent.click(screen.getByRole('button', { name: 'Spara 2 ägg' }));
    await waitFor(() => expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({
      count: 2, shell_colors: { blue: 2 }, shell_traits: { blue: { both: 2 } },
    })));
  });

  it('logs both traits on one egg, bounds each color separately and shows the saved breakdown', async () => {
    mount('/app/eggs?log=1');
    fireEvent.click(await screen.findByRole('button', { name: 'Ange antal per äggfärg' }));
    fireEvent.change(screen.getByLabelText('Mörkbrun'), { target: { value: '4' } });
    fireEvent.change(screen.getByLabelText('Blå'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Bloom och spräcklighet' }));
    const brown = within(screen.getByRole('group', { name: 'Mörkbrun · 4 ägg' }));
    const blue = within(screen.getByRole('group', { name: 'Blå · 3 ägg' }));
    fireEvent.change(brown.getByLabelText('Enbart spräckliga'), { target: { value: '2' } });
    fireEvent.change(brown.getByLabelText('Båda egenskaperna'), { target: { value: '3' } });
    expect(screen.getByRole('button', { name: 'Spara 7 ägg' })).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('5 av 4 ägg');
    fireEvent.change(brown.getByLabelText('Båda egenskaperna'), { target: { value: '1' } });
    fireEvent.change(blue.getByLabelText('Enbart synlig bloom'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Spara 7 ägg' }));
    await waitFor(() => expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({
      count: 7, shell_colors: { dark_brown: 4, blue: 3 },
      shell_traits: { dark_brown: { speckled: 2, both: 1 }, blue: { bloom: 1 } },
    })));
    const checkBreakdown = async () => {
      const summary = within(await screen.findByRole('list', { name: 'Äggfärger i plocket' }));
      const [brownEggs, blueEggs] = summary.getAllByRole('listitem');
      expect(within(brownEggs).getByText('Mörkbrun 4')).toBeVisible();
      expect(within(brownEggs).getByText('2 med enbart spräckligt skal')).toBeVisible();
      expect(within(brownEggs).getByText('1 med båda egenskaperna')).toBeVisible();
      expect(within(blueEggs).getByText('Blå 3')).toBeVisible();
      expect(within(blueEggs).getByText('1 med enbart synlig bloom')).toBeVisible();
    };
    await checkBreakdown();
    fireEvent.click(screen.getByRole('button', { name: 'Listvy' }));
    await checkBreakdown();
  });

  it('lets an egg of unknown color be marked, corrected and returned to unmarked', async () => {
    mount();
    fireEvent.click(await screen.findByRole('button', { name: /Ändra registreringen/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Bloom och spräcklighet' }));
    fireEvent.change(screen.getByLabelText('Båda egenskaperna'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Spara ändringar' }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith(original, {
      date: original.date, count: 8, shell_colors: { unknown: 8 }, shell_traits: { unknown: { both: 1 } },
    }));
    const breakdown = within(await screen.findByRole('list', { name: 'Äggfärger i plocket' }));
    expect(breakdown.getByText('Ej färgbestämd 8')).toBeVisible();
    expect(breakdown.getByText('1 med båda egenskaperna')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /Ändra registreringen/ }));
    fireEvent.change(screen.getByLabelText('Båda egenskaperna'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Spara ändringar' }));
    await waitFor(() => expect(rows[0].shell_traits).toBeNull());
    expect(rows[0].count).toBe(8);
  });

  it('adds eggs to any previous date through the direct backfill entry point', async () => {
    let finishSave: (value: EggLog) => void;
    mocks.create.mockImplementationOnce(() => new Promise<EggLog>((resolve) => { finishSave = resolve; }));
    mount('/app/eggs?log=1');
    fireEvent.change(await screen.findByLabelText('Datum', { exact: true }), { target: { value: '2025-04-03' } });
    fireEvent.change(screen.getByLabelText('Antal ägg', { exact: true }), { target: { value: '6' } });
    fireEvent.click(screen.getByRole('button', { name: 'Spara 6 ägg' }));
    await waitFor(() => expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({ date: '2025-04-03', count: 6 })));
    expect(toast).not.toHaveBeenCalled();
    finishSave!({ ...original, date: '2025-04-03', count: 6 });
    await waitFor(() => expect(screen.getByLabelText('Hitta en dag')).toHaveValue('2025-04-03'));
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith({ title: '6 ägg sparade för 3 april 2025', description: undefined });
  });

  it('opens the requested report date and saves an explicit zero only after confirmation', async () => {
    mount('/app/eggs?log=1&date=2025-04-04');
    expect(await screen.findByLabelText('Datum', { exact: true })).toHaveValue('2025-04-04');
    expect(screen.getByRole('button', { name: 'Välj antal ägg' })).toBeDisabled();
    expect(mocks.create).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Jag kollade – inga ägg' }));
    await waitFor(() => expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({ date: '2025-04-04', count: 0 })));
    await waitFor(() => expect(screen.getByLabelText('Hitta en dag')).toHaveValue('2025-04-04'));
    expect(toast).toHaveBeenCalledWith({ title: 'Kontroll sparad för 4 april 2025 · 0 ägg', description: undefined });
  });

  it('reports local storage when a network failure sends the egg to the offline queue', async () => {
    mocks.create.mockRejectedValueOnce(new Error('Failed to fetch'));
    mount('/app/eggs?log=1&date=2025-04-04');
    fireEvent.change(await screen.findByLabelText('Antal ägg', { exact: true }), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Spara 1 ägg' }));
    await waitFor(() => expect(enqueueEggLog).toHaveBeenCalledWith(expect.objectContaining({ date: '2025-04-04', count: 1 })));
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(toast).toHaveBeenCalledWith({
      title: '1 ägg sparat för 4 april 2025',
      description: 'Sparat på den här enheten. Synkas när du har uppkoppling.',
    });
  });

  it('corrects an existing date and count, refreshes totals and keeps the row identity', async () => {
    const client = mount();
    fireEvent.click(await screen.findByRole('button', { name: /Ändra registreringen/ }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Datum'), { target: { value: '2026-07-31' } });
    fireEvent.change(within(dialog).getByLabelText('Antal ägg'), { target: { value: '4' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Spara ändringar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(mocks.update).toHaveBeenCalledWith(original, { date: '2026-07-31', count: 4 });
    expect(mocks.create).not.toHaveBeenCalled();
    expect(client.getQueryData(['eggs'])).toEqual([{ ...original, date: '2026-07-31', count: 4 }]);
    expect(screen.getByLabelText('Hitta en dag')).toHaveValue('2026-07-31');
  });

  it('preserves the correction draft when saving fails', async () => {
    mocks.update.mockRejectedValue(new Error('Det gick inte att spara'));
    mount();
    fireEvent.click(await screen.findByRole('button', { name: /Ändra registreringen/ }));
    fireEvent.change(screen.getByLabelText('Antal ägg'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Spara ändringar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Det gick inte att spara');
    expect(screen.getByLabelText('Antal ägg')).toHaveValue(3);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('preserves a backfill draft on a server failure', async () => {
    mocks.create.mockRejectedValue(new Error('Serverfel'));
    mount('/app/eggs?log=1');
    fireEvent.change(await screen.findByLabelText('Datum', { exact: true }), { target: { value: '2026-07-12' } });
    fireEvent.change(screen.getByLabelText('Antal ägg'), { target: { value: '9' } });
    fireEvent.click(screen.getByRole('button', { name: 'Spara 9 ägg' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Spara 9 ägg' })).toBeEnabled());
    expect(screen.getByLabelText('Antal ägg')).toHaveValue(9);
    expect(screen.getByLabelText('Datum', { exact: true })).toHaveValue('2026-07-12');
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' }));
  });

  it('makes old dates reachable and keeps all entries of a busy day visible in both views', async () => {
    rows = Array.from({ length: 115 }, (_, i) => ({ ...original, id: `same-day-${i}`, count: 1 }));
    rows.push({ ...original, id: 'old', date: '2025-01-01' });
    mount();
    await waitFor(() => expect(screen.getAllByRole('button', { name: /Ändra registreringen/ })).toHaveLength(116));
    fireEvent.click(screen.getByRole('button', { name: 'Listvy' }));
    expect(screen.getAllByRole('button', { name: /Ändra registreringen/ })).toHaveLength(116);
    fireEvent.change(screen.getByLabelText('Hitta en dag'), { target: { value: '2025-01-01' } });
    expect(screen.getAllByRole('button', { name: /Ändra registreringen/ })).toHaveLength(1);
  }, 15_000); // Renders 116 rows in two views; slow CI runners exceed the 5s default.

  it('does not write when editing is cancelled', async () => {
    mount();
    fireEvent.click(await screen.findByRole('button', { name: /Ändra registreringen/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Avbryt' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('loads older complete days on demand', async () => {
    rows = Array.from({ length: 20 }, (_, i) => ({ ...original, id: `day-${i}`, date: `2026-08-${String(i + 1).padStart(2, '0')}` }));
    mount();
    await waitFor(() => expect(screen.getAllByRole('button', { name: /Ändra registreringen/ })).toHaveLength(14));
    fireEvent.click(screen.getByRole('button', { name: 'Visa äldre dagar' }));
    expect(screen.getAllByRole('button', { name: /Ändra registreringen/ })).toHaveLength(20);
  });

  it('keeps today’s add button on today even when history is filtered', async () => {
    mount();
    fireEvent.change(await screen.findByLabelText('Hitta en dag'), { target: { value: '2025-01-01' } });
    fireEvent.click(screen.getByRole('button', { name: /^Lägg till$/ }));
    const date = new Date();
    const today = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    expect(screen.getByLabelText('Datum', { exact: true })).toHaveValue(today);
  });

  it('does not allow pending offline entries to be edited in either view', async () => {
    rows = [{ ...original, id: 'pending-test' }];
    mount();
    expect(await screen.findByRole('button', { name: /Ändra registreringen/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Listvy' }));
    expect(screen.getByRole('button', { name: /Ändra registreringen/ })).toBeDisabled();
  });
});
