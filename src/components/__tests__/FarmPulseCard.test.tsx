import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PulseItem } from '@/lib/farmPulse';

const mocks = vi.hoisted(() => ({ complete: vi.fn(), haptic: vi.fn(), toast: vi.fn() }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('@/lib/reminderSchedule', () => ({ completeReminder: mocks.complete, REMINDERS_QUERY_KEY: ['reminders'] }));
vi.mock('@/lib/haptics', () => ({ hapticSuccess: mocks.haptic }));
vi.mock('@/hooks/use-toast', () => ({ toast: mocks.toast }));
vi.mock('@/lib/analytics', () => ({ trackEvent: vi.fn() }));

import FarmPulseCard from '@/components/dashboard/FarmPulseCard';

function renderCard(items: PulseItem[], options: { owner?: string; seasonKey?: string } = { owner: 'u1' }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <FarmPulseCard
          items={items}
          seasonKey={options.seasonKey ?? 'winter-2026'}
          reminders={[{ id: 'r1', user_id: options.owner, title: 'Kvalsterkoll', reminder_type: 'cleaning', recurrence: 'monthly', due_date: '2026-10-28', status: 'overdue' }]}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const reminderItem: PulseItem = { id: 'reminder-r1', kind: 'reminder', tone: 'urgent', reminderId: 'r1', title: 'Kvalsterkoll', detail: 'Försenad 2 dagar', priority: 92 };
const seasonItem: PulseItem = { id: 'season-winter', kind: 'season', tone: 'calm', title: 'Vinterläge på gården', detail: 'Dagarna är kortare.', href: '/honskalender', ctaLabel: 'Vinterrutiner', priority: 10 };

describe('FarmPulseCard', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    mocks.complete.mockResolvedValue({ nextDueDate: '2026-12-01' });
  });

  it('renderar ingenting när allt är lugnt', () => {
    const { container } = renderCard([]);
    expect(container).toBeEmptyDOMElement();
  });

  it('sparar ägarens påminnelse en gång och ger kvitto först efter svar', async () => {
    let finish!: (value: { nextDueDate: string | null }) => void;
    mocks.complete.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    renderCard([reminderItem]);
    const button = screen.getByRole('button', { name: 'Markera Kvalsterkoll som klar' });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(mocks.complete).toHaveBeenCalledTimes(1));
    expect(mocks.complete).toHaveBeenCalledWith(expect.objectContaining({ id: 'r1', user_id: 'u1' }), 'u1');
    expect(button).toBeDisabled();
    expect(mocks.haptic).not.toHaveBeenCalled();
    await act(async () => finish({ nextDueDate: '2026-12-01' }));
    await waitFor(() => expect(mocks.haptic).toHaveBeenCalledOnce());
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Påminnelsen är klar' }));
  });

  it.each(['u2', undefined])('visar en läslänk när ägarskap inte är verifierat (%s)', (owner) => {
    renderCard([reminderItem], { owner });
    expect(screen.queryByRole('button', { name: 'Markera Kvalsterkoll som klar' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Visa Kvalsterkoll' })).toHaveAttribute('href', '/app/reminders');
    expect(mocks.complete).not.toHaveBeenCalled();
  });

  it('behåller påminnelsen och återöppnar knappen vid sparfel', async () => {
    mocks.complete.mockRejectedValue(new Error('Ingen anslutning'));
    renderCard([reminderItem]);
    const button = screen.getByRole('button', { name: 'Markera Kvalsterkoll som klar' });
    fireEvent.click(button);
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Kunde inte bocka av' })));
    expect(button).toBeEnabled();
    expect(screen.getByText('Kvalsterkoll')).toBeInTheDocument();
    expect(mocks.haptic).not.toHaveBeenCalled();
  });

  it('minns en dold säsongsrad och visar den igen nästa säsong', () => {
    const { unmount } = renderCard([seasonItem]);
    expect(screen.getByRole('link', { name: 'Vinterrutiner' })).toHaveAttribute('href', '/honskalender');
    fireEvent.click(screen.getByRole('button', { name: 'Dölj för den här säsongen' }));
    expect(screen.queryByText('Vinterläge på gården')).not.toBeInTheDocument();
    unmount();
    const again = renderCard([seasonItem]);
    expect(again.container).toBeEmptyDOMElement();
    again.unmount();
    renderCard([seasonItem], { seasonKey: 'winter-2027' });
    expect(screen.getByText('Vinterläge på gården')).toBeInTheDocument();
  });

  it('behåller signalernas prioriterade ordning', () => {
    renderCard([reminderItem, seasonItem]);
    expect(screen.getAllByRole('listitem').map((item) => item.querySelector('strong')?.textContent)).toEqual(['Kvalsterkoll', 'Vinterläge på gården']);
  });
});
