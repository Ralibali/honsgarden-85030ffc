import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import DailyFarmReport from './DailyFarmReport';
import type { ReportProps } from './dailyReport';

const db = vi.hoisted(() => ({
  currentUser: vi.fn(), from: vi.fn(), select: vi.fn(), eq: vi.fn(),
  orders: vi.fn(), journal: vi.fn(),
}));
vi.mock('@/lib/farmScope', () => ({ getUserId: db.currentUser }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      db.from(table);
      return {
        select(projection: string) { db.select(projection); return this; },
        eq(key: string, value: string) { db.eq(key, value); return this; },
        or() { return this; }, order() { return this; }, range() { return this; },
        is() { return this; }, gte() { return this; }, lte() { return this; },
        abortSignal() { return table === 'egg_sales' ? db.journal() : this; },
        overrideTypes() { return db.orders(); },
      };
    },
  },
}));

const props: ReportProps = {
  accountId: 'owner', today: '2026-03-30', eggs: [], hatchings: [],
  feedRecords: [{ user_id: 'owner', date: '2026-03-10', cost: 200 }],
};
function showReport(input = props) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <DailyFarmReport {...input} />
    </MemoryRouter>
  </QueryClientProvider>);
}

beforeEach(() => {
  vi.clearAllMocks();
  db.currentUser.mockResolvedValue('owner');
  db.orders.mockResolvedValue({ data: [
    { id: 'a', seller_user_id: 'owner', status: 'confirmed', payment_status: 'unpaid', packs: 3 },
  ] });
  db.journal.mockResolvedValue({ data: [
    { id: 'b', user_id: 'owner', paid: true, sale_date: '2026-03-15', amount: 80, source_booking_id: null },
  ] });
});

describe('Agdas gårdsrapport på Idag', () => {
  it('öppnar rätt delar i äggboden och hämtar aldrig kundernas uppgifter', async () => {
    showReport();
    const button = await screen.findByRole('button', { name: /Agdas gårdsrapport.*1 bokning att förbereda/ });
    expect(button.closest('[data-private-content]')).toBeTruthy();
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link')).toBeNull();
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(await screen.findByRole('link', { name: /40 %/ })).toHaveAttribute('href', '/app/egg-sales?tab=sales');
    expect(screen.getByRole('link', { name: /3 kartor att packa/ })).toHaveAttribute('href', '/app/egg-sales');
    expect(db.eq).toHaveBeenCalledWith('seller_user_id', 'owner');
    expect(db.eq).toHaveBeenCalledWith('user_id', 'owner');
    expect(db.select.mock.calls.flat().join(',')).not.toMatch(/customer|phone|email|\*/);
  });

  it('hämtar ingen äggbod vid kontobyte', async () => {
    db.currentUser.mockResolvedValue('another');
    showReport();
    fireEvent.click(await screen.findByRole('button', { name: /Agdas gårdsrapport/ }));
    expect(await screen.findByText(/gick inte att läsa/)).toBeVisible();
    expect(db.from).not.toHaveBeenCalled();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('behåller bokningsraden vid journalfel och tillåter ett nytt försök', async () => {
    db.journal.mockResolvedValueOnce({ data: null, error: 'offline' });
    showReport();
    fireEvent.click(await screen.findByRole('button', { name: /Agdas gårdsrapport/ }));
    expect(await screen.findByRole('link', { name: /att förbereda/ })).toBeVisible();
    expect(screen.queryByText(/%/)).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Försök igen' }));
    expect(await screen.findByRole('link', { name: /40 %/ })).toBeVisible();
    expect(db.orders).toHaveBeenCalledTimes(1);
    expect(db.journal).toHaveBeenCalledTimes(2);
  });

  it('utelämnar rapport och journalfråga utan underlag', async () => {
    db.orders.mockResolvedValue({ data: [] });
    const { container } = showReport({ ...props, feedRecords: [] });
    await waitFor(() => expect(db.orders).toHaveBeenCalledOnce());
    expect(db.journal).not.toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });
});
