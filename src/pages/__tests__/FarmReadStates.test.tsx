import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import Feed from '@/pages/Feed';
import Reminders from '@/pages/Reminders';
import Health from '@/pages/Health';

const reads = vi.hoisted(() => ({ feed: vi.fn(), eggs: vi.fn(), reminders: vi.fn(), health: vi.fn() }));
vi.mock('@/lib/api', () => ({ api: { getFeedRecords: reads.feed, getEggs: reads.eggs, getHens: async () => [], getFlocks: async () => [] } }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'fixture', subscription_status: 'premium' } }) }));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }));
vi.mock('@/hooks/useFeedWeighing', () => ({ useFeedWeighing: () => ({ data: null, isLoading: false, isError: false, refetch: vi.fn() }) }));
vi.mock('@/hooks/useActiveKarens', () => ({ useActiveKarens: () => ({ data: [], isLoading: false, isError: false, refetch: vi.fn() }) }));
vi.mock('@/components/affiliate/AffiliateProductStrip', () => ({ default: () => null }));
vi.mock('@/components/farm/FeedTools', () => ({ default: () => null }));
vi.mock('@/lib/reminderSchedule', () => ({ REMINDERS_QUERY_KEY: ['reminders'], fetchReminders: reads.reminders, completeReminder: vi.fn() }));
vi.mock('@/lib/farmScope', () => ({ getFarmUserIds: async () => ['fixture'] }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: (table: string) => {
  const query = { select: vi.fn(), in: vi.fn(), eq: vi.fn(), order: vi.fn() };
  query.select.mockReturnValue(query); query.in.mockReturnValue(query); query.eq.mockReturnValue(query);
  query.order.mockImplementation(() => table === 'health_events' ? reads.health() : Promise.resolve({ data: [], error: null }));
  return query;
} } }));

function mount(component: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter>{component}</MemoryRouter></QueryClientProvider>);
}

beforeEach(() => {
  vi.clearAllMocks();
  reads.feed.mockResolvedValue([]); reads.eggs.mockResolvedValue([]); reads.reminders.mockResolvedValue([]);
  reads.health.mockResolvedValue({ data: [], error: null });
});

describe('farm read errors never become empty records', () => {
  it('shows retry for feed instead of starting a new empty journal', async () => {
    reads.feed.mockRejectedValueOnce(new Error('Offline'));
    mount(<Feed />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Kunde inte läsa foderöversikten');
    expect(screen.queryByText('Foderjournalen är redo')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Försök igen' }));
    expect(await screen.findByText('Foderjournalen är redo')).toBeInTheDocument();
  });

  it('retries reminders instead of declaring the list empty', async () => {
    reads.reminders.mockRejectedValueOnce(new Error('Offline'));
    mount(<Reminders />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Kunde inte läsa dina påminnelser');
    fireEvent.click(screen.getByRole('button', { name: 'Försök igen' }));
    await waitFor(() => expect(reads.reminders).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole('heading', { name: 'Påminnelser' })).toBeInTheDocument();
  });

  it('never displays health or withdrawal summaries after a failed health read', async () => {
    reads.health.mockResolvedValueOnce({ data: null, error: new Error('Offline') });
    mount(<Health />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Kunde inte läsa hälsa och karenstid');
    expect(screen.queryByText('Ingen hälsodata ännu')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Försök igen' }));
    expect(await screen.findByText('Ingen hälsodata ännu')).toBeInTheDocument();
  });
});
