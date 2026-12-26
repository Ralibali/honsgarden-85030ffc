import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { hatchCalendarDays } from '@/lib/tools/hatchCalendar';
import HatchCalendar from './HatchCalendar';

describe('HatchCalendar', () => {
  it('visar dag 0–21 utan datum innan startdagen är vald', () => {
    render(<HatchCalendar />);
    expect(screen.getAllByRole('row')).toHaveLength(23);
    expect(screen.queryByRole('columnheader', { name: 'Datum' })).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Välj ett datum');
  });

  it('fyller i datum och kläckdag när startdagen väljs och tömmer dem igen', () => {
    render(<HatchCalendar />);
    const input = screen.getByLabelText('När lades äggen till ruvning?');
    fireEvent.change(input, { target: { value: '2027-04-01' } });
    expect(screen.getByRole('status')).toHaveTextContent('torsdag 22 april 2027');
    const day18 = screen.getByRole('rowheader', { name: '18' }).closest('tr')!;
    expect(within(day18).getByText(/19 apr/)).toBeInTheDocument();
    expect(day18).toHaveTextContent('Sluta vända');
    fireEvent.change(input, { target: { value: '' } });
    expect(screen.queryByRole('columnheader', { name: 'Datum' })).toBeNull();
  });
});

describe('hatchCalendarDays', () => {
  it('räknar rätt över sommartid, årsskifte och skottdag', () => {
    expect(hatchCalendarDays('2027-03-20').at(-1)?.date).toBe('2027-04-10');
    expect(hatchCalendarDays('2026-12-26').at(-1)?.date).toBe('2027-01-16');
    expect(hatchCalendarDays('2028-02-20').at(-1)?.date).toBe('2028-03-12');
  });
  it('ger inga datum för ett ogiltigt startdatum', () => {
    expect(hatchCalendarDays('2027-02-30').every((day) => day.date === null)).toBe(true);
  });
  it('ber bara om vändning före dag 18', () => {
    const turning = hatchCalendarDays().filter((day) => day.task.startsWith('Vänd')).map((day) => day.day);
    expect(turning).toEqual(Array.from({ length: 17 }, (_, i) => i + 1));
  });
});
