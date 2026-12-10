import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { computeWeekProgress } from '@/lib/logStreak';
import { onUnlockCelebration } from '@/lib/unlockBus';
import WeekRingCard from '@/components/dashboard/WeekRingCard';

const days = (dates: string[], count = 1) => dates.map((date) => ({ date, count }));
const FULL_WEEK = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08'];

describe('WeekRingCard', () => {
  it('skiljer loggade, saknade, dagens och kommande datum åt', () => {
    const week = computeWeekProgress(days(FULL_WEEK.slice(0, 2), 0), '2026-11-05')!;
    render(<MemoryRouter><WeekRingCard week={week} streak={2} winter /></MemoryRouter>);
    expect(screen.getByRole('heading', { level: 3, name: 'Loggade dagar den här veckan' })).toBeInTheDocument();
    expect(screen.getByTestId('week-ring-summary')).toHaveTextContent('2 av 7 dagar loggade');
    expect(screen.getByText('2 dagar i rad')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(7);
    expect(screen.getByLabelText('måndag 2 november: loggad')).toBeInTheDocument();
    expect(screen.getByLabelText('onsdag 4 november: ingen loggning')).toBeInTheDocument();
    expect(screen.getByLabelText('torsdag 5 november, idag: inte loggad än')).toHaveAttribute('aria-current', 'date');
    expect(screen.getByLabelText('fredag 6 november: kommande dag')).toBeInTheDocument();
  });

  it('bekräftar alla sju dagar i raden utan att öppna ett helskärmsfirande', () => {
    const celebrations: string[] = [];
    const off = onUnlockCelebration((celebration) => celebrations.push(celebration.title));
    const week = computeWeekProgress(days(FULL_WEEK, 0), '2026-11-08')!;
    const first = render(<MemoryRouter><WeekRingCard week={week} streak={7} winter /></MemoryRouter>);
    expect(screen.getByTestId('week-ring-summary')).toHaveTextContent('Alla sju dagar har en registrering.');
    expect(screen.getByLabelText('söndag 8 november, idag: loggad')).toHaveAttribute('aria-current', 'date');
    first.unmount();
    render(<MemoryRouter><WeekRingCard week={week} streak={7} demo /></MemoryRouter>);
    off();
    expect(celebrations).toEqual([]);
  });

  it('visar kalenderveckans verkliga datum också över ett årsskifte', () => {
    const week = computeWeekProgress([], '2027-01-01')!;
    const { container } = render(<MemoryRouter><WeekRingCard week={week} streak={0} /></MemoryRouter>);
    expect([...container.querySelectorAll('time')].map((time) => time.getAttribute('datetime'))).toEqual([
      '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03',
    ]);
    expect(screen.getByLabelText('fredag 1 januari, idag: inte loggad än')).toBeInTheDocument();
    expect(screen.getByText('28/12')).toBeInTheDocument();
    expect(screen.getByText('3/1')).toBeInTheDocument();
  });

  it('öppnar rätt datum för en saknad passerad dag men länkar aldrig nollregistreringar, idag, framtiden eller demodata', () => {
    const week = computeWeekProgress(days(FULL_WEEK.slice(0, 2), 0), '2026-11-05')!;
    const view = render(<MemoryRouter><WeekRingCard week={week} streak={0} /></MemoryRouter>);
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Logga ägg för onsdag 4 november, ingen loggning' }))
      .toHaveAttribute('href', '/app/eggs?log=1&date=2026-11-04');

    view.rerender(<MemoryRouter><WeekRingCard week={week} streak={0} demo /></MemoryRouter>);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByLabelText('onsdag 4 november: ingen loggning')).toBeInTheDocument();
  });
});
