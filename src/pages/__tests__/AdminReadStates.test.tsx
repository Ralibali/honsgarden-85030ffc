import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import Admin from '@/pages/Admin';

const reads = vi.hoisted(() => ({ check: vi.fn(), stats: vi.fn(), users: vi.fn(), feedback: vi.fn() }));
vi.mock('@/lib/api', () => ({ api: { adminCheck: reads.check, adminStats: reads.stats, adminUsers: reads.users, adminFeedback: reads.feedback } }));
vi.mock('@/components/admin/UserInsightsDashboard', () => ({ default: () => <p>Insikter</p> }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: vi.fn() } } }));

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter><Admin /></MemoryRouter></QueryClientProvider>);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('__BUILD_TIME__', '2026-12-09T12:00:00Z');
  reads.check.mockResolvedValue({ is_admin: true });
  reads.stats.mockResolvedValue({ user_count: 0, premium_count: 0, egg_records: 0, hen_count: 0, terms_count: 0 });
  reads.users.mockResolvedValue([]);
  reads.feedback.mockResolvedValue([]);
});

describe('administrative read states', () => {
  it('offers retry for failed access checks and performs no protected reads', async () => {
    reads.check.mockRejectedValueOnce(new Error('Offline'));
    mount();
    expect(await screen.findByRole('alert')).toHaveTextContent('Kunde inte kontrollera din behörighet');
    expect(screen.queryByText('Åtkomst nekad')).not.toBeInTheDocument();
    expect(reads.stats).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Försök igen' }));
    expect(await screen.findByRole('heading', { name: 'Admin' })).toBeInTheDocument();
  });

  it('renders actual denial without running administrative reads', async () => {
    reads.check.mockResolvedValue({ is_admin: false });
    mount();
    expect(await screen.findByText('Åtkomst nekad')).toBeInTheDocument();
    expect(reads.stats).not.toHaveBeenCalled();
    expect(reads.users).not.toHaveBeenCalled();
  });

  it.each([
    ['Användare', 'users', 'Kunde inte läsa användarna'],
    ['Feedback', 'feedback', 'Kunde inte läsa feedback'],
  ] as const)('keeps %s failures distinct from empty lists and retries the read', async (tab, key, title) => {
    reads[key].mockRejectedValueOnce(new Error('Offline'));
    mount();
    fireEvent.mouseDown(await screen.findByRole('tab', { name: tab }), { button: 0, ctrlKey: false });
    expect(await screen.findByRole('alert')).toHaveTextContent(title);
    expect(screen.queryByText(/Inga användare hittades|Ingen feedback ännu/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Försök igen' }));
    expect(await screen.findByText(key === 'users' ? 'Inga användare hittades.' : 'Ingen feedback ännu.')).toBeInTheDocument();
    expect(reads[key]).toHaveBeenCalledTimes(2);
  });
});
