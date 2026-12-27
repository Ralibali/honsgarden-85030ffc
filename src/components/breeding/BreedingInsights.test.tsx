import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import BreedingInsights from './BreedingInsights';
import PairPreview from './PairPreview';

const db = vi.hoisted(() => ({ from: vi.fn(), scope: vi.fn(), read: vi.fn() }));
vi.mock('@/lib/farmScope', () => ({ getFarmUserIds: async () => ['own', 'family'] }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'own', subscription_status: 'premium', premium_type: 'paid' } }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: db.from } }));

const rows = {
  hens: [
    { id: 'r', name: 'Sture', species: 'chicken', hen_type: 'rooster', is_active: true, mother_id: 'm' },
    { id: 'h', name: 'Britta', species: 'chicken', hen_type: 'hen', is_active: true, mother_id: 'm' },
    { id: 'h2', name: 'Maj', species: 'chicken', hen_type: 'hen', is_active: true },
    { id: 'm', name: 'Maja', species: 'chicken', hen_type: 'hen', is_active: false },
    { id: 'c', name: 'Liten', species: 'chicken', hen_type: 'chick', is_active: true },
    { id: 'd', name: 'Kajsa', species: 'duck', hen_type: 'hen', is_active: true },
  ],
  hatch_sessions: [
    { id: 's1', name: 'April', species: 'chicken', set_date: '2026-04-01', breed: 'Brahma', breeding_pair_id: 'p', eggs_set: 5, eggs_hatched: 0 },
    { id: 's2', name: 'Maj', species: 'chicken', set_date: '2025-05-01', breed: 'Brahma', breeding_pair_id: 'p', eggs_set: 10, eggs_hatched: 9 },
  ],
  breeding_pairs: [{ id: 'p', name: 'Vårparet' }],
};

beforeEach(() => {
  vi.clearAllMocks();
  db.read.mockImplementation((table: keyof typeof rows) => ({ data: rows[table], error: null }));
  db.from.mockImplementation((table: keyof typeof rows) => ({
    select() { return this; },
    in(field: string, values: string[]) { db.scope(table, field, values); return this; },
    order() { return this; },
    abortSignal() { return this; },
    range() { return db.read(table); },
  }));
});

function show(element: React.ReactNode) {
  const client = new QueryClient();
  return render(<QueryClientProvider client={client}><MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{element}</MemoryRouter></QueryClientProvider>);
}

describe('Avel 2.0', () => {
  it('avgränsar samtliga frågor och väljer enbart aktiva vuxna djur av samma art', async () => {
    show(<BreedingInsights />);
    const male = await screen.findByRole('combobox', { name: 'Hane' });
    const female = screen.getByRole('combobox', { name: 'Hona' });
    expect(female).toBeDisabled();
    fireEvent.change(male, { target: { value: 'r' } });
    expect(within(female).getAllByRole('option').map(el => el.textContent)).toEqual(['Välj hona', 'Britta · Höns', 'Maj · Höns']);
    fireEvent.change(female, { target: { value: 'h' } });
    expect(screen.getByText('En gemensam förälder')).toBeInTheDocument();
    expect(screen.getByText(/Båda har Maja/)).toBeInTheDocument();
    fireEvent.change(female, { target: { value: 'h2' } });
    expect(screen.getByText('För lite underlag')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Maj' })).toHaveAttribute('href', '/app/hens/h2');
    expect(screen.queryByText('En gemensam förälder')).not.toBeInTheDocument();
    for (const table of Object.keys(rows)) expect(db.scope).toHaveBeenCalledWith(table, 'user_id', ['own', 'family']);
  });

  it('visar jämförelser efter par och år med tillgängligt underlag', async () => {
    show(<BreedingInsights />);
    expect(await screen.findByText('9 av 15 insatta ägg kläcktes · 2 kullar')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'Jämför efter' }), { target: { value: 'breeding_pair_id' } });
    expect(screen.getByText('Vårparet')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'Startår' }), { target: { value: '2026' } });
    expect(screen.getByText('0 av 5 insatta ägg kläcktes · 1 kull')).toBeInTheDocument();
  });

  it('visar resultat för samtliga valda honor i formuläret', async () => {
    show(<PairPreview roosterId="r" henIds={['h', 'h2', 'd']} />);
    expect(await screen.findByText('En gemensam förälder')).toBeInTheDocument();
    expect(screen.getByText('För lite underlag')).toBeInTheDocument();
    expect(screen.getByText('Olika arter')).toBeInTheDocument();
  });

  it('skiljer läsfel från tomma uppgifter och hämtar på nytt', async () => {
    db.read.mockReturnValueOnce({ data: null, error: new Error('Offline') });
    show(<PairPreview roosterId="r" henIds={['h']} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Släktskapet kunde inte kontrolleras');
    fireEvent.click(screen.getByText('Försök igen'));
    expect(await screen.findByText('En gemensam förälder')).toBeInTheDocument();
  });
});
