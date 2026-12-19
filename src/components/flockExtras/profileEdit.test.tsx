import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import HenProfile from '@/pages/HenProfile';

const db = vi.hoisted(() => ({ profile: vi.fn(), save: vi.fn(), toast: vi.fn(), role: vi.fn(), eq: vi.fn() }));
vi.mock('@/lib/api', () => ({ api: {
  getHenProfile: db.profile, updateHen: db.save, getEggs: async () => [], getFlocks: async () => [],
} }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'alice' } }) }));
vi.mock('@/hooks/use-toast', () => ({ toast: db.toast }));
vi.mock('@/components/hen/HenHandoff', () => ({ default: () => null }));
vi.mock('@/components/HenAvatar', () => ({ default: () => null }));
vi.mock('@/components/AIHealthNoteHelper', () => ({ default: () => null }));
vi.mock('@/components/hen/SetParentsDialog', () => ({ default: () => null }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  auth: { getSession: async () => ({ data: { session: {} } }) },
  rpc: db.role,
  from: (table: string) => ({
    select() { return this; }, order() { return this; },
    eq(field: string, value: string) { db.eq(table, field, value); return this; },
    maybeSingle: async () => ({ data: { name: 'Novemberkullen', actual_hatch_date: '2026-11-15' } }),
    range: async () => ({ data: [
      { weighed_on: '2026-11-16', grams: 57 }, { weighed_on: '2026-11-30', grams: 145 },
    ] }),
  }),
} }));

const chick = {
  id: 'bird1', name: 'Siri', user_id: 'alice', species: 'duck', hen_type: 'chick', hatch_session_id: 'batch1',
  flock_id: 'garden', birth_date: '2026-11-15', is_active: true, health_logs: [], notes: 'Tidigt kläckt',
};
beforeEach(() => {
  vi.clearAllMocks();
  let bird = { ...chick };
  db.profile.mockImplementation(async () => bird);
  db.role.mockResolvedValue({ data: false });
  db.save.mockImplementation(async (_id: string, patch: Partial<typeof bird>) => {
    bird = { ...bird, ...patch };
    return bird;
  });
});

async function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}>
    <MemoryRouter initialEntries={['/app/hens/bird1']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes><Route path="/app/hens/:henId" element={<HenProfile />} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>);
  return screen.findByRole('button', { name: 'Redigera' });
}

async function change(stage: string) {
  const button = screen.getByRole('button', { name: 'Redigera' });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  expect(screen.queryByRole('combobox', { name: 'Art' })).toBeNull();
  fireEvent.change(screen.getByLabelText('Kön och utvecklingsstadium'), { target: { value: stage } });
  fireEvent.click(screen.getByRole('button', { name: 'Spara' }));
}

it('rättar unge till hane och sedan ung hona på samma individ med kull och viktkurva', async () => {
  await show();
  await change('rooster');
  expect(await screen.findByText('Anka · Hane')).toBeVisible();
  expect(db.save).toHaveBeenNthCalledWith(1, 'bird1', { hen_type: 'rooster' });
  await change('pullet');
  expect(await screen.findByText('Anka · Ung hona')).toBeVisible();
  expect(db.save).toHaveBeenNthCalledWith(2, 'bird1', { hen_type: 'pullet' });
  expect(await screen.findByText(/Kull · Novemberkullen/)).toBeVisible();
  expect(db.eq).toHaveBeenCalledWith('hatch_sessions', 'id', 'batch1');
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'Vikt' }), { button: 0 });
  expect(await screen.findByRole('img', { name: /Viktutveckling för Siri/ })).toBeVisible();
  expect(db.eq).toHaveBeenCalledWith('hen_weighings', 'hen_id', 'bird1');
});

it('tillåter rättelse av unghöna till tupp', async () => {
  db.profile.mockResolvedValueOnce({ ...chick, species: 'chicken', hen_type: 'pullet' })
    .mockResolvedValue({ ...chick, species: 'chicken', hen_type: 'rooster' });
  db.save.mockResolvedValue({ ...chick, species: 'chicken', hen_type: 'rooster' });
  await show();
  await change('rooster');
  expect(await screen.findByText('Höns · Tupp')).toBeVisible();
  expect(db.toast).toHaveBeenCalledTimes(1);
  expect(db.save).toHaveBeenCalledWith('bird1', { hen_type: 'rooster' });
});

it('visar varför en förälder eller avelsfågel inte kan byta roll och behåller utkastet', async () => {
  db.profile.mockResolvedValue({ ...chick, hen_type: 'rooster' });
  db.save.mockRejectedValue(new Error('Fågelns roll är knuten till avkomma eller avelspar.'));
  await show();
  await change('pullet');
  expect(await screen.findByRole('alert')).toHaveTextContent(/förälder eller ingår i ett avelspar/);
  expect(screen.getByLabelText('Kön och utvecklingsstadium')).toHaveValue('pullet');
  expect(db.toast).not.toHaveBeenCalled();
});

it('visar ingen framgång om API returnerar den gamla raden', async () => {
  db.save.mockResolvedValue(chick);
  await show();
  await change('rooster');
  expect(await screen.findByRole('alert')).toHaveTextContent(/inte att bekräfta/);
  expect(db.toast).not.toHaveBeenCalled();
});

it('visar inte redigeringsfält för en läsare på delad gård', async () => {
  db.profile.mockResolvedValue({ ...chick, user_id: 'bob' });
  const button = await show();
  await waitFor(() => expect(db.role).toHaveBeenCalledWith('has_farm_role_for_owner', {
    _owner_uid: 'bob', _required_role: 'editor',
  }));
  expect(button).toBeDisabled();
  fireEvent.click(button);
  expect(screen.queryByLabelText('Kön och utvecklingsstadium')).toBeNull();
});
