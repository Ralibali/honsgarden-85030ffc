import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import Breeding from '@/pages/Breeding';

const db = vi.hoisted(() => ({ from: vi.fn(), add: vi.fn(), role: vi.fn(), toast: vi.fn() }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'me', subscription_status: 'premium', premium_type: 'paid' } }) }));
vi.mock('@/hooks/use-toast', () => ({ toast: db.toast }));
vi.mock('@/lib/farmScope', () => ({ getFarmUserIds: async () => ['me', 'editor', 'readonly'] }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: db.from, rpc: db.role } }));
vi.mock('@/lib/api', () => ({ api: { getHatchings: async () => [{ outcome_session_id: 'linked' }] } }));
vi.mock('@/pages/Hatching', () => ({ default: () => null }));
vi.mock('@/components/PremiumGate', () => ({ PremiumGate: ({ children }: { children: React.ReactNode }) => children }));
vi.mock('@/components/BreedingAnalysisCard', () => ({ default: () => null }));

const data = {
  hens: [
    { id: 'a', name: 'Albert', is_active: true, hen_type: 'rooster', user_id: 'me', species: 'chicken' },
    { id: 'b', name: 'Beata', is_active: true, hen_type: 'hen', user_id: 'editor', species: 'chicken' },
    { id: 'c', name: 'Cilla', is_active: true, hen_type: 'hen', user_id: 'readonly', species: 'chicken' },
    { id: 'd', name: 'Dora', is_active: true, hen_type: 'hen', user_id: 'me', species: 'duck' },
  ],
  breeding_pairs: [
    { id: 'one', name: 'Hönsparet', user_id: 'me', rooster_id: 'a', hen_ids: ['b'] },
    { id: 'two', name: 'Andra gårdens par', user_id: 'readonly', hen_ids: ['c'] },
    { id: 'three', name: 'Ankgruppen', user_id: 'me', hen_ids: ['d'] },
    { id: 'empty', name: 'Utan fågel', user_id: 'me', hen_ids: [] },
    { id: 'lost', name: 'Saknar profil', user_id: 'me', hen_ids: ['unknown'] },
    { id: 'mix', name: 'Blandat', user_id: 'me', hen_ids: ['b', 'd'] },
  ],
  hatch_sessions: [
    { id: 'linked', name: 'Automatisk', user_id: 'me' },
    { id: 'manual', name: 'Manuell', user_id: 'me' },
    { id: 'other', name: 'Delad', user_id: 'editor' },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  db.role.mockImplementation((_, args) => ({ abortSignal: () => ({ data: args._owner_uid === 'editor', error: null }) }));
  db.add.mockResolvedValue({ error: null });
  db.from.mockImplementation((table: keyof typeof data) => ({
    select() { return this; }, in() { return this; }, eq() { return this; },
    order() { return this; }, abortSignal() { return this; },
    range() { return { data: data[table], error: null }; },
    insert(row: unknown) { return db.add(table, row); },
  }));
});

function show(tab: 'pairs' | 'hatches') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  render(<QueryClientProvider client={client}>
    <MemoryRouter initialEntries={['/app/avel?tab=' + tab]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Breeding />
    </MemoryRouter>
  </QueryClientProvider>);
  return invalidate;
}
function change(name: string, value: string) {
  fireEvent.change(screen.getByLabelText(name), { target: { value } });
}

describe('avelspar och historik', () => {
  it('tillåter rätt art och delade djur med skrivrätt', async () => {
    const invalidated = show('pairs');
    fireEvent.click(await screen.findByRole('button', { name: 'Nytt avelspar' }));
    change('Namn på paret', 'Vårparet');
    change('Hane', 'a');
    expect(screen.getByRole('button', { name: 'Spara' })).toBeDisabled();
    expect(screen.queryByRole('checkbox', { name: /Cilla|Dora/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: /Beata/ }));
    expect(await screen.findByText('För lite underlag')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Spara' }));
    await waitFor(() => expect(db.add).toHaveBeenCalledWith('breeding_pairs', expect.objectContaining({
      name: 'Vårparet', user_id: 'me', rooster_id: 'a', hen_ids: ['b'],
    })));
    expect(invalidated).toHaveBeenCalledWith({ queryKey: ['breeding_pairs'] });
  });

  it('döljer radering för länkade och andras resultat samt begränsar val till rätt art och konto', async () => {
    const invalidated = show('hatches');
    expect(await screen.findByRole('button', { name: 'Ta bort Manuell' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ta bort Automatisk|Ta bort Delad/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Lägg till äldre resultat' }));
    const pairs = screen.getByLabelText('Avelspar (valfritt)');
    await within(pairs).findByText('Hönsparet');
    expect(within(pairs).getAllByRole('option').map(o => o.textContent)).toEqual(['Inget par', 'Hönsparet']);
    change('Avelspar (valfritt)', 'one');
    change('Art', 'duck');
    expect(pairs).toHaveValue('');
    expect(within(pairs).getAllByRole('option').map(o => o.textContent)).toEqual(['Inget par', 'Ankgruppen']);
    change('Namn', 'Vårkullen');
    change('Ägg insatta', '12');
    change('Befruktade', '4');
    change('Kläckta', '5');
    fireEvent.click(screen.getByRole('button', { name: 'Spara' }));
    await waitFor(() => expect(db.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Kunde inte spara' })));
    expect(db.add).not.toHaveBeenCalled();
    change('Kläckta', '0');
    fireEvent.click(screen.getByRole('button', { name: 'Spara' }));
    await waitFor(() => expect(db.add).toHaveBeenCalledWith('hatch_sessions', expect.objectContaining({
      species: 'duck', breeding_pair_id: null, eggs_set: 12, eggs_fertile: 4, eggs_hatched: 0,
    })));
    expect(invalidated).toHaveBeenCalledWith({ queryKey: ['hatch_sessions'] });
    expect(invalidated).toHaveBeenCalledWith({ queryKey: ['hatch-statistics'] });
  });
});
