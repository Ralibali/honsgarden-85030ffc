import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import YearRecapCard from '@/components/dashboard/YearRecapCard';

const mocks = vi.hoisted(() => ({ owner: 'u1', track: vi.fn() }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: mocks.owner } }) }));
vi.mock('@/lib/analytics', () => ({ trackEvent: (...args: unknown[]) => mocks.track(...args) }));

const show = (year = 2026) => render(<MemoryRouter><YearRecapCard recap={{ year, totalEggs: 1567 }} /></MemoryRouter>);
const heading = (year = 2026) => screen.queryByRole('heading', { name: `Mitt hönsår ${year}` });

describe('YearRecapCard', () => {
  beforeEach(() => { localStorage.clear(); mocks.track.mockClear(); mocks.owner = 'u1'; });

  it('leder till hönsåret och mäter visning och klick utan äggantal', () => {
    show();
    expect(heading()).toBeInTheDocument();
    expect(screen.getByText(/^1\s567$/)).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Se och dela' });
    expect(link).toHaveAttribute('href', '/app/year-report');
    fireEvent.click(link);
    expect(mocks.track.mock.calls).toEqual([['Year Recap Card Shown'], ['Year Recap Card Clicked']]);
  });

  it('förblir dolt för året och kontot men kommer tillbaka nästa år', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Dölj Mitt hönsår' }));
    expect(heading()).not.toBeInTheDocument();
    cleanup();
    mocks.track.mockClear();

    show();
    expect(heading()).not.toBeInTheDocument();
    expect(mocks.track).not.toHaveBeenCalled();
    cleanup();

    show(2027);
    expect(heading(2027)).toBeInTheDocument();
    cleanup();

    mocks.owner = 'u2';
    show();
    expect(heading()).toBeInTheDocument();
  });
});
