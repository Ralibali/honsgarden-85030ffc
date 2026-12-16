import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { sv } from 'date-fns/locale';
import { Calendar } from '../calendar';

const month = new Date(2026, 11, 1);
const selected = new Date(2026, 11, 16);

describe('Calendar / reminders', () => {
  it('selects a Swedish calendar date and updates the accessible selection', () => {
    const onSelect = vi.fn();
    function Picker() {
      const [date, setDate] = useState<Date | undefined>(selected);
      return <Calendar mode="single" locale={sv} defaultMonth={month} selected={date}
        onSelect={(next) => { setDate(next); onSelect(next); }} weekStartsOn={1} autoFocus />;
    }
    render(<Picker />);
    expect(screen.getByRole('grid', { name: /december 2026/i })).toBeInTheDocument();
    const date = screen.getByRole('button', { name: /17 december 2026/i });
    fireEvent.click(date);
    expect(onSelect.mock.calls[0][0]).toEqual(new Date(2026, 11, 17));
    expect(date.closest('[role="gridcell"]')).toHaveAttribute('aria-selected', 'true');
  });

  it('navigates months and prevents disabled-day selection', () => {
    const onSelect = vi.fn();
    const { container } = render(<Calendar mode="single" defaultMonth={month} disabled={selected} onSelect={onSelect} />);
    const day = container.querySelector('[data-day="2026-12-16"] button');
    expect(day).toBeDisabled();
    fireEvent.click(day!);
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /next month/i }));
    expect(screen.getByRole('grid', { name: /january 2027/i })).toBeInTheDocument();
  });
});
