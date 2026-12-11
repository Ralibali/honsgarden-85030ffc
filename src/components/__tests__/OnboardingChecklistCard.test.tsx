import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import OnboardingChecklistCard from '../dashboard/OnboardingChecklistCard';

type Props = React.ComponentProps<typeof OnboardingChecklistCard>;
const empty: Props = { hensCount: 0, loggedDaysCount: 0, feedRecordsCount: 0 };
const mockUser = vi.hoisted(() => ({ id: 'test-user-1' }));
const mockNavigate = vi.fn();
const mockTrackEvent = vi.fn();
const mockGetFlocks = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: mockUser.id } }) }));
vi.mock('@/lib/api', () => ({ api: { getFlocks: (...args: unknown[]) => mockGetFlocks(...args) } }));
vi.mock('@/lib/analytics', () => ({ trackEvent: (...args: unknown[]) => mockTrackEvent(...args) }));

function renderCard(props: Props = empty) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = (current: Props) => (
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <OnboardingChecklistCard {...current} />
      </MemoryRouter>
    </QueryClientProvider>
  );
  const result = render(view(props));
  return { ...result, update: (next: Props) => result.rerender(view(next)) };
}

beforeEach(() => {
  localStorage.clear();
  mockUser.id = 'test-user-1';
  mockNavigate.mockReset();
  mockTrackEvent.mockReset();
  mockGetFlocks.mockReset();
  mockGetFlocks.mockResolvedValue([]);
});
afterEach(cleanup);

describe('OnboardingChecklistCard', () => {
  it('visar framsteg och nästa steg med checklistan stängd från början', async () => {
    renderCard();
    expect(await screen.findByRole('heading', { name: 'Kom igång' })).toBeVisible();
    expect(screen.getByText('0 av 4')).toBeVisible();
    expect(screen.getByRole('progressbar', { name: 'Kom-igång-framsteg' })).toHaveAttribute('aria-valuenow', '0');
    expect(screen.getByRole('button', { name: 'Skapa flock' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Visa alla steg' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('list', { name: 'Kom-igång-steg' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Lägg in foder/ })).not.toBeInTheDocument();
  });

  it('öppnar och stänger alla steg samt behåller det frivilliga fodervalets destination', async () => {
    renderCard();
    fireEvent.click(await screen.findByRole('button', { name: 'Visa alla steg' }));
    const list = screen.getByRole('list', { name: 'Kom-igång-steg' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(5);
    expect(within(list).getByRole('button', { name: 'Lägg till höna' })).toBeVisible();
    expect(within(list).getByRole('button', { name: 'Registrera första dagen' })).toBeVisible();
    expect(within(list).getByRole('button', { name: 'Registrera sju dagar' })).toBeVisible();
    fireEvent.click(within(list).getByRole('button', { name: /Lägg in foder \(valfritt\)/ }));
    expect(mockNavigate).toHaveBeenLastCalledWith('/app/feed');
    expect(screen.getByText('0 av 4')).toBeVisible();
    const collapse = screen.getByRole('button', { name: 'Dölj alla steg' });
    expect(collapse).toHaveAttribute('aria-expanded', 'true');
    expect(collapse).toHaveAttribute('aria-controls', list.id);
    fireEvent.click(collapse);
    expect(screen.queryByRole('list', { name: 'Kom-igång-steg' })).not.toBeInTheDocument();
  });

  it('räknar verkliga framsteg och visar registrerade dagar när insikter är nästa steg', async () => {
    mockGetFlocks.mockResolvedValue([{ id: 'f1', name: 'Hönshuset' }]);
    renderCard({ hensCount: 3, loggedDaysCount: 2, feedRecordsCount: 0 });
    expect(await screen.findByText('3 av 4')).toBeVisible();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '75');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '3 av 4 steg klara');
    expect(screen.getByText(/2 av 7 dagar registrerade/)).toHaveTextContent('Även 0 ägg räknas; dagarna behöver inte vara i följd.');
    fireEvent.click(screen.getByRole('button', { name: 'Se dina registreringar' }));
    expect(mockNavigate).toHaveBeenLastCalledWith('/app/eggs');
    fireEvent.click(screen.getByRole('button', { name: 'Visa alla steg' }));
    const list = screen.getByRole('list', { name: 'Kom-igång-steg' });
    expect(within(list).getByRole('button', { name: 'Skapa flock klart' })).toBeDisabled();
    expect(within(list).getByRole('button', { name: 'Registrera sju dagar' })).toBeEnabled();
    expect(within(list).getByRole('button', { name: /Lägg in foder \(valfritt\)/ })).toBeEnabled();
    expect(mockTrackEvent).not.toHaveBeenCalledWith('Onboarding Completed');
  });

  it.each([
    { flocks: [], hensCount: 0, cta: 'Skapa flock', href: '/app/hens?create=flock' },
    { flocks: [{ id: 'f1' }], hensCount: 0, cta: 'Lägg till höna', href: '/app/hens?create=hen' },
    { flocks: [{ id: 'f1' }], hensCount: 2, cta: 'Registrera dagen', href: '/app/eggs' },
  ])('leder nästa steg "$cta" till befintlig destination', async ({ flocks, hensCount, cta, href }) => {
    mockGetFlocks.mockResolvedValue(flocks);
    renderCard({ ...empty, hensCount });
    fireEvent.click(await screen.findByRole('button', { name: cta }));
    expect(mockNavigate).toHaveBeenCalledWith(href);
  });

  it('sparar dölj-valet och återöppnar en kompakt guide efter en ny sidvisning', async () => {
    const first = renderCard();
    fireEvent.click(await screen.findByRole('button', { name: 'Visa alla steg' }));
    fireEvent.click(screen.getByRole('button', { name: 'Dölj introduktionen' }));
    expect(localStorage.getItem('honsgarden-onboarding-checklist-dismissed-test-user-1')).toBe('1');
    expect(screen.queryByRole('heading', { name: 'Kom igång' })).not.toBeInTheDocument();
    first.unmount();
    renderCard();
    fireEvent.click(await screen.findByRole('button', { name: 'Visa kom-igång-guiden igen' }));
    expect(localStorage.getItem('honsgarden-onboarding-checklist-dismissed-test-user-1')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Kom igång' })).toBeVisible();
    expect(screen.queryByRole('list', { name: 'Kom-igång-steg' })).not.toBeInTheDocument();
    expect(mockTrackEvent.mock.calls.filter(([event]) => event === 'Onboarding Viewed')).toHaveLength(1);
  });

  it('håller dölj-valet separat när det inloggade kontot byts', async () => {
    localStorage.setItem('honsgarden-onboarding-checklist-dismissed-test-user-1', '1');
    const view = renderCard();
    expect(await screen.findByRole('button', { name: 'Visa kom-igång-guiden igen' })).toBeVisible();
    mockUser.id = 'test-user-2';
    view.update(empty);
    expect(await screen.findByRole('heading', { name: 'Kom igång' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Dölj introduktionen' }));
    expect(localStorage.getItem('honsgarden-onboarding-checklist-dismissed-test-user-2')).toBe('1');
    fireEvent.click(screen.getByRole('button', { name: 'Visa kom-igång-guiden igen' }));
    expect(localStorage.getItem('honsgarden-onboarding-checklist-dismissed-test-user-2')).toBeNull();
    expect(localStorage.getItem('honsgarden-onboarding-checklist-dismissed-test-user-1')).toBe('1');
  });

  it('låter genomförda obligatoriska steg avsluta guiden utan foderinköp', async () => {
    mockGetFlocks.mockResolvedValue([{ id: 'f1' }]);
    renderCard({ hensCount: 3, loggedDaysCount: 7, feedRecordsCount: 0 });
    await waitFor(() => expect(mockTrackEvent).toHaveBeenCalledWith('Onboarding Completed'));
    expect(screen.queryByRole('heading', { name: 'Kom igång' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Visa kom-igång/ })).not.toBeInTheDocument();
    expect(mockTrackEvent).not.toHaveBeenCalledWith('Onboarding Step Completed', { step: 'feed_recorded' });
  });

  it('behåller deduplicerade framstegshändelser när registrerade dagar uppdateras', async () => {
    mockGetFlocks.mockResolvedValue([{ id: 'f1' }]);
    const view = renderCard({ hensCount: 1, loggedDaysCount: 1, feedRecordsCount: 0 });
    await screen.findByText('3 av 4');
    view.update({ hensCount: 1, loggedDaysCount: 2, feedRecordsCount: 0 });
    expect(screen.getByText(/2 av 7 dagar registrerade/)).toBeVisible();
    expect(mockTrackEvent.mock.calls.filter(([event, fields]) => event === 'Onboarding Step Completed' && fields.step === 'first_log_day')).toHaveLength(1);
    view.update({ hensCount: 1, loggedDaysCount: 7, feedRecordsCount: 0 });
    await waitFor(() => expect(mockTrackEvent).toHaveBeenCalledWith('Onboarding Completed'));
    view.update({ hensCount: 1, loggedDaysCount: 8, feedRecordsCount: 0 });
    expect(mockTrackEvent.mock.calls.filter(([event]) => event === 'Onboarding Completed')).toHaveLength(1);
  });
});
