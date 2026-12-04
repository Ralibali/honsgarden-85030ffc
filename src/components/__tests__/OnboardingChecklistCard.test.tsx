import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import OnboardingChecklistCard from '../dashboard/OnboardingChecklistCard';

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'test-user-1' } }),
}));

const mockGetFlocks = vi.fn();
vi.mock('@/lib/api', () => ({
  api: {
    getFlocks: (...args: unknown[]) => mockGetFlocks(...args),
  },
}));

function renderCard(props: { hensCount: number; eggsCount: number; feedRecordsCount: number }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <OnboardingChecklistCard {...props} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('OnboardingChecklistCard', () => {
  beforeEach(() => {
    localStorage.clear();
    mockGetFlocks.mockReset();
    mockGetFlocks.mockResolvedValue([]);
  });

  it('visar nästa steg för en ny gård och öppnar hela checklistan på begäran', async () => {
    renderCard({ hensCount: 0, eggsCount: 0, feedRecordsCount: 0 });

    const toggle = await screen.findByRole('button', { name: 'Kom igång 0 av 5' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('link', { name: 'Skapa flock' })).toHaveAttribute('href', '/app/hens?create=flock');
    expect(screen.queryByRole('link', { name: 'Lägg till höna' })).not.toBeInTheDocument();

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Lägg till höna' })).toHaveAttribute('href', '/app/hens?create=hen');
    expect(screen.getByRole('link', { name: 'Logga första ägget' })).toHaveAttribute('href', '/app/eggs?log=1');
    expect(screen.getByRole('link', { name: 'Registrera ett foderinköp' })).toHaveAttribute('href', '/app/feed');
    expect(screen.getByRole('link', { name: 'Följ värpningen i statistiken' })).toHaveAttribute('href', '/app/statistics');
  });

  it('räknar framsteg utifrån verklig data', async () => {
    mockGetFlocks.mockResolvedValue([{ id: 'f1', name: 'Hönshuset' }]);
    renderCard({ hensCount: 3, eggsCount: 2, feedRecordsCount: 0 });

    expect(await screen.findByRole('button', { name: 'Kom igång 3 av 5' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Registrera ett foderinköp' })).toBeInTheDocument();
  });

  it('visar bara en öppningsbar rad när alla steg är klara', async () => {
    mockGetFlocks.mockResolvedValue([{ id: 'f1', name: 'Hönshuset' }]);
    renderCard({ hensCount: 1, eggsCount: 7, feedRecordsCount: 1 });

    const toggle = await screen.findByRole('button', { name: 'Introduktion klar 5 av 5' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
    expect(screen.getAllByText('Klart.')).toHaveLength(5);
  });

  it('kan döljas och återöppnas för samma användare', async () => {
    const key = 'honsgarden-onboarding-checklist-dismissed-test-user-1';
    const firstView = renderCard({ hensCount: 0, eggsCount: 0, feedRecordsCount: 0 });

    fireEvent.click(await screen.findByRole('button', { name: 'Dölj introduktionen' }));
    expect(localStorage.getItem(key)).toBe('1');

    firstView.unmount();
    renderCard({ hensCount: 0, eggsCount: 0, feedRecordsCount: 0 });
    expect(screen.queryByRole('heading', { name: /Kom igång/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Visa introduktionen' }));
    expect(localStorage.getItem(key)).toBeNull();
    expect(await screen.findByRole('list')).toBeInTheDocument();
  });
});
