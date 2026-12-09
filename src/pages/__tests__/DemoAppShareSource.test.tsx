import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DemoApp from '@/pages/DemoApp';

const track = vi.hoisted(() => vi.fn());
vi.mock('@/lib/analytics', () => ({ trackEvent: (...args: unknown[]) => track(...args) }));
vi.mock('@/lib/demoShim', () => ({ installDemoShim: () => () => {}, uninstallDemoShim: () => {} }));
vi.mock('@/lib/demoHandoff', () => ({ trackDemoNavigation: () => () => {} }));
vi.mock('@/hooks/useSeo', () => ({ useSeo: () => {} }));
vi.mock('@/hooks/useAuth', () => ({ DemoAuthProvider: ({ children }: { children: React.ReactNode }) => children }));
vi.mock('@/pages/DashboardV3', () => ({ default: () => <div>Provflocken</div> }));
vi.mock('@/pages/Diary', () => ({ default: () => <div>Provdagboken</div> }));

beforeEach(() => { track.mockClear(); localStorage.clear(); });

describe('Månadsbild → provflock → registrering', () => {
  it('behåller den tillåtna källan genom navigation och konto-CTA', async () => {
    render(<MemoryRouter initialEntries={['/demo?source=month_recap_share']}><DemoApp /></MemoryRouter>);
    await waitFor(() => expect(track).toHaveBeenCalledWith('Demo Opened', { source: 'month_recap_share' }));
    fireEvent.click(screen.getByRole('link', { name: 'Dagbok' }));
    expect(screen.getByText('Provdagboken')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Idag' })).toHaveAttribute('href', '/demo?source=month_recap_share');
    const join = screen.getByRole('link', { name: 'Skapa konto gratis' });
    expect(join).toHaveAttribute('href', '/login?mode=register&source=month_recap_share');
    join.addEventListener('click', event => event.preventDefault());
    fireEvent.click(join);
    await waitFor(() => expect(track).toHaveBeenCalledWith('Demo To Signup', { source: 'month_recap_share' }));
  });

  it('för inte vidare godtyckliga sökparametrar eller personuppgifter', async () => {
    render(<MemoryRouter initialEntries={['/demo?source=private@example.se']}><DemoApp /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Skapa konto gratis' })).toHaveAttribute('href', '/login?mode=register');
    expect(screen.getByRole('link', { name: 'Dagbok' })).toHaveAttribute('href', '/demo?view=diary');
    await waitFor(() => expect(track).toHaveBeenCalledWith('Demo Opened', {}));
    expect(JSON.stringify(track.mock.calls)).not.toContain('private@example.se');
  });
});
