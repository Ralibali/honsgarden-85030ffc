import { beforeEach, it, vi, expect } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Hatching from '../Hatching';
import { readToolDraft, storeToolDraft } from '@/lib/tools/resultDraft';

const f = vi.hoisted(() => ({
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
vi.mock('@/lib/api', () => ({
  api: {
    getHatchings: f.load,
    createHatching: f.start,
    deleteHatching: f.deleteBatch,
    getHens: () => [],
    getFlocks: () => [],
  },
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: f.rpc,
    from: () => ({
      select() {
        return this;
      },
      eq() {
        return this;
      },
      order() {
        return this;
      },
      range() {
        return { data: [] };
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
