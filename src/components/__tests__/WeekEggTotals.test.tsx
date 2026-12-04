import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import WeekEggTotals from '@/components/dashboard/WeekEggTotals';

describe('WeekEggTotals', () => {
  it('visar ett nollplock och en saknad dag olika och summerar flera plock per dag', () => {
    render(<WeekEggTotals today="2026-12-05" eggs={[
      { date: '2026-11-29', count: 0 },
      { date: '2026-12-05', count: 3 },
      { date: '2026-12-05', count: 2 },
    ]} />);
    expect(screen.getByText('2026-11-29 · 0 ägg')).toBeInTheDocument();
    expect(screen.getByText('2026-12-01 · Ingen registrering')).toBeInTheDocument();
    expect(screen.getByText('2026-12-05 · 5 ägg')).toBeInTheDocument();
    expect(screen.getByText(/2 av 7 dagar registrerade/)).toBeInTheDocument();
    expect(screen.queryByText(/än föregående/)).toBeNull();
  });

  it('jämför två helt registrerade perioder även om förra periodens summa var noll', () => {
    const eggs = Array.from({ length: 14 }, (_, index) => ({
      date: `2026-11-${String(index + 1).padStart(2, '0')}`,
      count: index < 7 ? 0 : 2,
    }));
    render(<WeekEggTotals today="2026-11-14" eggs={eggs} />);
    expect(screen.getByText('14 fler än föregående sju dagar')).toBeInTheDocument();
  });
});
