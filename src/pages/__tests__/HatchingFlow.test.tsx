import { beforeEach, it, vi, expect } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Hatching from '../Hatching';
import { readToolDraft, storeToolDraft } from '@/lib/tools/resultDraft';

const f = vi.hoisted(() => ({
  rows: vi.fn(),
  parents: vi.fn(),
  pair: vi.fn(),
  toast: vi.fn(),
  start: vi.fn(),
  load: vi.fn(),
  rpc: vi.fn(),
  list: vi.fn(),
  remove: vi.fn(),
  deleteBatch: vi.fn(),
}));
vi.mock('@/components/affiliate/AffiliateProductStrip', () => ({ default: () => null }));
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'myself', subscription_status: 'free' } }),
}));
vi.mock('@/lib/datetime', () => ({ todayInTz: () => '2026-12-19' }));
vi.mock('@/hooks/use-toast', () => ({ toast: f.toast }));
vi.mock('@/lib/api', () => ({
  api: {
    getHatchings: f.load,
    createHatching: f.start,
    deleteHatching: f.deleteBatch,
    getHens: f.parents,
    getFlocks: () => [],
  },
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: f.rpc,
    from: (table: string) => ({
      select() {
        return this;
      },
      eq() {
        return this;
      },
      order() {
        return this;
      },
      single: f.pair,
      range() {
        return { data: table === 'hatch_observations' ? f.rows() : [] };
      },
    }),
    storage: { from: () => ({ list: f.list, remove: f.remove }) },
  },
}));
const batch = {
  id: 'h1',
  user_id: 'myself',
  species: 'goose',
  egg_count: 12,
  start_date: '2026-11-20',
  status: 'incubating',
  notes: 'November',
};
function mount(search = '') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/app/avel?tab=hatching' + search]}>
      <QueryClientProvider client={client}>
        <Hatching />
      </QueryClientProvider>
    </MemoryRouter>
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  f.rows.mockReturnValue([]);
  f.parents.mockReturnValue([]);
  f.pair.mockResolvedValue({ data: { name: 'Gässen', hen_ids: ['a', 'b'], rooster_id: 'd' }, error: null });
  f.rpc.mockResolvedValue({ data: false, error: null });
  f.load.mockResolvedValue([batch]);
  f.start.mockResolvedValue(batch);
});
it('låter den första gratiskullen fortsätta efter dag 7 och lämnar uppgraderingen till nästa kull', async () => {
  mount();
  expect(await screen.findByText('Inom beräknad kläckperiod')).toBeInTheDocument();
  expect(await screen.findByRole('link', { name: 'Starta fler med Plus' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Ny kull' })).toBeNull();
  fireEvent.click(screen.getByText('Registrera kläckresultat'));
  fireEvent.change(screen.getByLabelText('Antal kläckta'), { target: { value: '4' } });
  fireEvent.click(screen.getByText('Spara kläckresultat'));
  await waitFor(() =>
    expect(f.rpc).toHaveBeenCalledWith(
      'confirm_hatch_outcome',
      expect.objectContaining({ p_id: 'h1', p_count: 4, p_add_birds: true })
    )
  );
});
it('tar med datum och art, och skapar en kull först på användarens begäran', async () => {
  f.load.mockResolvedValue([]);
  f.rpc.mockResolvedValue({ data: true, error: null });
  const id = storeToolDraft({ kind: 'hatching', species: 'muscovy', startDate: '2026-12-19' });
  mount('&draft=' + id);
  expect(await screen.findByLabelText('Startdatum')).toHaveValue('2026-12-19');
  expect(screen.getByRole('combobox', { name: /Art/ })).toHaveValue('muscovy');
  expect(f.start).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Antal ägg'), { target: { value: '8' } });
  fireEvent.click(screen.getByText('Spara kull'));
  await waitFor(() =>
    expect(f.start).toHaveBeenCalledWith(
      expect.objectContaining({
        species: 'muscovy',
        start_date: '2026-12-19',
        expected_hatch_date: '2027-01-23',
        egg_count: 8,
      })
    )
  );
  await waitFor(() => expect(readToolDraft(id)).toBeNull());
});
it('stänger inte ute läsare men döljer redigering och borttagning på delad kull', async () => {
  f.load.mockResolvedValue([{ ...batch, user_id: 'another' }]);
  mount();
  expect(await screen.findByText('Äggkarta')).toBeVisible();
  expect(screen.queryByText('Registrera kläckresultat')).toBeNull();
  expect(screen.queryByLabelText('Ta bort November')).toBeNull();
});
it('tar bort enbart tillhörande foton efter bekräftad radering av kullen', async () => {
  const file = crypto.randomUUID() + '.jpg';
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  f.deleteBatch.mockResolvedValue(undefined);
  f.list.mockResolvedValueOnce({ data: [{ name: file }] }).mockResolvedValueOnce({ data: [] });
  f.remove.mockResolvedValue({ error: null });
  mount();
  fireEvent.click(await screen.findByLabelText('Ta bort November'));
  await waitFor(() => expect(f.remove).toHaveBeenCalledWith(['myself/h1/' + file]));
  expect(f.deleteBatch.mock.invocationCallOrder[0]).toBeLessThan(f.remove.mock.invocationCallOrder[0]);
  vi.restoreAllMocks();
});
it('sätter gränser utifrån senaste status per ägg och låter osedda ägg räknas manuellt', async () => {
  f.rows.mockReturnValue([
    { egg_no: 1, status: 'hatched', observed_on: '2026-12-19' },
    { egg_no: 1, status: 'removed', observed_on: '2026-12-18' },
    { egg_no: 2, status: 'removed', observed_on: '2026-12-18' },
  ]);
  mount();
  fireEvent.click(await screen.findByText('Registrera kläckresultat'));
  fireEvent.click(await screen.findByText('Använd 1 kläckt ägg från äggkartan'));
  const count = screen.getByLabelText('Antal kläckta');
  const save = screen.getByText('Spara kläckresultat');
  expect(count).toHaveValue(1);
  expect(count).toHaveAttribute('min', '1');
  expect(count).toHaveAttribute('max', '11');
  for (const value of ['0', '12']) {
    fireEvent.change(count, { target: { value } });
    expect(save).toBeDisabled();
    expect(screen.getByText(/Ange mellan 1 och 11/)).toBeVisible();
  }
  fireEvent.change(count, { target: { value: '11' } });
  expect(save).toBeEnabled();
  fireEvent.change(screen.getByLabelText('Resultatdatum'), { target: { value: '2026-12-18' } });
  expect(screen.getByText(/observationer efter/)).toBeVisible();
});
it.each([1, 2])('hämtar bara entydiga föräldrar med %i honor i avelsparet', async (size) => {
  f.load.mockResolvedValue([{ ...batch, breeding_pair_id: 'p' }]);
  f.pair.mockResolvedValue({
    data: { name: 'Gässen', hen_ids: ['a', 'b'].slice(0, size), rooster_id: 'd' },
    error: null,
  });
  const base = { species: 'goose', hen_type: 'hen', user_id: 'myself', birth_date: null };
  f.parents.mockReturnValue([
    { ...base, id: 'a', name: 'Alfa' },
    { ...base, id: 'b', name: 'Beta' },
    { ...base, id: 'c', name: 'Utomstående' },
    { ...base, id: 'd', name: 'Delta', hen_type: 'rooster' },
  ]);
  mount();
  fireEvent.click(await screen.findByText('Registrera kläckresultat'));
  fireEvent.change(screen.getByLabelText('Antal kläckta'), { target: { value: '3' } });
  fireEvent.click(await screen.findByText(/från avelsparet/));
  expect(screen.queryByRole('option', { name: 'Utomstående' })).toBeNull();
  expect(screen.getByRole('combobox', { name: /Moder/ })).toHaveValue(size === 1 ? 'a' : '');
  expect(screen.getByRole('combobox', { name: /Fader/ })).toHaveValue('d');
  fireEvent.click(screen.getByText('Spara kläckresultat'));
  await waitFor(() =>
    expect(f.rpc).toHaveBeenCalledWith(
      'confirm_hatch_outcome',
      expect.objectContaining({ p_mother: size === 1 ? 'a' : null, p_father: 'd' })
    )
  );
});
it('visar en konflikt och hämtar det resultat en annan redaktör sparat', async () => {
  mount();
  fireEvent.click(await screen.findByText('Registrera kläckresultat'));
  fireEvent.change(screen.getByLabelText('Antal kläckta'), { target: { value: '0' } });
  f.rpc.mockResolvedValueOnce({ error: { code: 'P4001', message: 'Kullen har redan ett annat resultat.' } });
  fireEvent.click(screen.getByText('Spara kläckresultat'));
  await waitFor(() =>
    expect(f.toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: expect.stringMatching(/annat resultat/) })
    )
  );
  await waitFor(() => expect(f.load).toHaveBeenCalledTimes(2));
});
it('hämtar uppdaterad äggkarta efter konflikt med en ny observation', async () => {
  mount();
  fireEvent.click(await screen.findByText('Registrera kläckresultat'));
  fireEvent.change(screen.getByLabelText('Antal kläckta'), { target: { value: '0' } });
  await waitFor(() => expect(f.rows).toHaveBeenCalled());
  f.rows.mockReturnValue([{ egg_no: 3, status: 'hatched', observed_on: '2026-12-19' }]);
  f.rpc.mockResolvedValueOnce({ error: { code: 'P4002', message: 'Kontrollera resultatet.' } });
  fireEvent.click(screen.getByText('Spara kläckresultat'));
  expect(await screen.findByText(/Ange mellan 1 och 12/)).toBeVisible();
  expect(screen.getByText('Spara kläckresultat')).toBeDisabled();
});
