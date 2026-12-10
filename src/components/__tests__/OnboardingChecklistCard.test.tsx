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

  it('visar nästa steg kompakt och öppnar alla steg med samma knapp', async () => {
    renderCard({ hensCount: 0, loggedDaysCount: 0, feedRecordsCount: 0 });

    const toggle = await screen.findByRole('button', { name: /Visa steg/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveTextContent('Skapa en flock');
    expect(screen.getByLabelText('0 av 4 steg klara')).toHaveTextContent('0/4');
    expect(screen.queryByRole('list', { name: 'Kom-igång-steg' })).not.toBeInTheDocument();

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById(toggle.getAttribute('aria-controls')!)).toBeVisible();
    expect(screen.getByRole('list', { name: 'Kom-igång-steg' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Lägg till dina hönor' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Logga dagens ägg' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Lägg till foderinköp (valfritt)' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Följ dina första sju dagar' })).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: /Dölj steg/ }));
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Ange antal' })).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Kom-igång-steg' })).not.toBeInTheDocument();
  });

  it('räknar framsteg utifrån verklig data', async () => {
    mockGetFlocks.mockResolvedValue([{ id: 'f1', name: 'Hönshuset' }]);
    renderCard({ hensCount: 3, loggedDaysCount: 2, feedRecordsCount: 0 });

    expect(await screen.findByLabelText('3 av 4 steg klara')).toHaveTextContent('3/4');
    const toggle = screen.getByRole('button', { name: /Visa steg/ });
    expect(toggle).toHaveTextContent('Följ dina första sju dagar');
    fireEvent.click(toggle);
    expect(screen.getByText(/2 av 7 dagar har en registrering/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Skapa en flock Klart' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Logga dagens ägg Klart' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Se dina registreringar' }));
    expect(mockNavigate).toHaveBeenCalledWith('/app/eggs');
  });

  it('skickar flock-steget till hen-sidan med create=flock', async () => {
    renderCard({ hensCount: 0, loggedDaysCount: 0, feedRecordsCount: 0 });
    fireEvent.click(await screen.findByRole('button', { name: /Visa steg/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Skapa flock' }));
    expect(mockNavigate).toHaveBeenCalledWith('/app/hens?create=flock');
  });

  it('skickar höna-steget till hen-sidan med create=hen', async () => {
    mockGetFlocks.mockResolvedValue([{ id: 'f1', name: 'Hönshuset' }]);
    renderCard({ hensCount: 0, loggedDaysCount: 0, feedRecordsCount: 0 });
    fireEvent.click(await screen.findByRole('button', { name: /Visa steg/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Lägg till höna' }));
    expect(mockNavigate).toHaveBeenCalledWith('/app/hens?create=hen');
  });

  it('öppnar det befintliga äggformuläret när första loggningen är nästa steg', async () => {
    mockGetFlocks.mockResolvedValue([{ id: 'f1', name: 'Hönshuset' }]);
    renderCard({ hensCount: 3, loggedDaysCount: 0, feedRecordsCount: 0 });
    const toggle = await screen.findByRole('button', { name: /Visa steg/ });
    expect(toggle).toHaveTextContent('Logga dagens ägg');
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole('button', { name: 'Ange antal' }));
    expect(mockNavigate).toHaveBeenCalledWith('/app/eggs?log=1');
  });

  it('kan återöppnas efter att användaren stängt den', async () => {
    localStorage.setItem('honsgarden-onboarding-checklist-dismissed-test-user-1', '1');
    renderCard({ hensCount: 0, loggedDaysCount: 0, feedRecordsCount: 0 });
    expect(screen.queryByRole('button', { name: /Visa steg/ })).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Visa kom-igång-guiden igen' }));
    expect(localStorage.getItem('honsgarden-onboarding-checklist-dismissed-test-user-1')).toBeNull();
    expect(await screen.findByRole('button', { name: /Visa steg/ })).toHaveAttribute('aria-expanded', 'false');
  });
});
