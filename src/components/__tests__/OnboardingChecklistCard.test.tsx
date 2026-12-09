import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import OnboardingChecklistCard from '../dashboard/OnboardingChecklistCard';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'test-user-1' } }),
}));

const mockGetFlocks = vi.fn();
vi.mock('@/lib/api', () => ({
  api: {
    getFlocks: (...args: unknown[]) => mockGetFlocks(...args),
  },
}));

function renderCard(props: { hensCount: number; loggedDaysCount: number; feedRecordsCount: number }) {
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
    mockNavigate.mockReset();
    mockGetFlocks.mockReset();
    mockGetFlocks.mockResolvedValue([]);
  });

  it('visar den lugna första-veckan-resan för en helt ny användare', async () => {
    renderCard({ hensCount: 0, loggedDaysCount: 0, feedRecordsCount: 0 });

    expect(await screen.findByText('En liten sak i taget räcker')).toBeInTheDocument();
    expect(screen.getByText('Ge hönsgården en plats')).toBeInTheDocument();
    expect(screen.getByText('0 av 4')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Se hela resan' }));

    expect(screen.getByText('Presentera dina hönor')).toBeInTheDocument();
    expect(screen.getByText('Registrera första dagen')).toBeInTheDocument();
    expect(screen.getByText('Låt ekonomin bli begriplig (valfritt)')).toBeInTheDocument();
    expect(screen.getByText('Följ flockens första dagar')).toBeInTheDocument();
  });

  it('räknar framsteg utifrån verklig data', async () => {
    mockGetFlocks.mockResolvedValue([{ id: 'f1', name: 'Hönshuset' }]);
    renderCard({ hensCount: 3, loggedDaysCount: 2, feedRecordsCount: 0 });

    expect(await screen.findByText('3 av 4')).toBeInTheDocument();
    expect(screen.getByText('Följ flockens första dagar')).toBeInTheDocument();
    expect(screen.getByText(/2 av 7 dagar har en registrering/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Se dina registreringar' }));
    expect(mockNavigate).toHaveBeenCalledWith('/app/eggs');
  });

  it('skickar flock-steget till hen-sidan med create=flock', async () => {
    renderCard({ hensCount: 0, loggedDaysCount: 0, feedRecordsCount: 0 });
    fireEvent.click(await screen.findByRole('button', { name: 'Skapa flock' }));
    expect(mockNavigate).toHaveBeenCalledWith('/app/hens?create=flock');
  });

  it('skickar höna-steget till hen-sidan med create=hen', async () => {
    mockGetFlocks.mockResolvedValue([{ id: 'f1', name: 'Hönshuset' }]);
    renderCard({ hensCount: 0, loggedDaysCount: 0, feedRecordsCount: 0 });
    fireEvent.click(await screen.findByRole('button', { name: 'Lägg till höna' }));
    expect(mockNavigate).toHaveBeenCalledWith('/app/hens?create=hen');
  });

  it('kan återöppnas efter att användaren stängt den', async () => {
    localStorage.setItem('honsgarden-onboarding-checklist-dismissed-test-user-1', '1');
    renderCard({ hensCount: 0, loggedDaysCount: 0, feedRecordsCount: 0 });
    expect(screen.queryByText('En liten sak i taget räcker')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Visa kom-igång-guiden igen' }));
    expect(localStorage.getItem('honsgarden-onboarding-checklist-dismissed-test-user-1')).toBeNull();
    expect(await screen.findByText('En liten sak i taget räcker')).toBeInTheDocument();
  });
});
