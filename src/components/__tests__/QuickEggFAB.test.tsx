import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { QuickEggFAB } from '@/components/QuickEggFAB';
import { eggLogReceipt } from '@/lib/eggLogReceipt';
import * as records from '@/lib/personalRecords';
import { writeScoped } from '@/lib/userScopedStorage';

const { create, enqueue, toast } = vi.hoisted(() => ({
  create: vi.fn(), enqueue: vi.fn(), toast: vi.fn(),
}));
vi.mock('@/lib/api', () => ({
  api: { createEggRecord: create, getHens: async () => [], getFlocks: async () => [] },
}));
vi.mock('@/lib/offlineQueue', () => ({ enqueueEggLog: enqueue }));
vi.mock('@/lib/datetime', async (original) => ({
  ...await original<typeof import('@/lib/datetime')>(), todayLocal: () => '2026-12-05',
}));
vi.mock('@/hooks/use-toast', () => ({ toast }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'member' } }) }));
vi.mock('@/components/SettingsTrustPortal', () => ({ default: () => null }));
vi.mock('@/lib/feedback', () => ({ feedbackCelebrate: vi.fn(), feedbackTap: vi.fn(), hapticTap: vi.fn() }));

const earlier = { id: 'earlier', date: '2026-12-03', count: 2 };

function openQuickLog() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(['hens'], [{ id: 'hen', is_active: true, name: 'Rut', hen_type: 'hen' }]);
  client.setQueryData(['flocks'], []);
  client.setQueryData(['eggs'], [earlier]);
  render(
    <MemoryRouter><QueryClientProvider client={client}><QuickEggFAB /></QueryClientProvider></MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Registrera ägg (E)' }));
  return client;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(records, 'checkPersonalRecords');
  localStorage.clear();
});
afterEach(() => {
  onlineManager.setOnline(true);
  vi.restoreAllMocks();
});

it('ger kvitto för inskickat antal och gårdagens datum även om formuläret ändras under sparning', async () => {
  const saved = { id: 'saved', date: '2026-12-04', count: 3, hen_id: 'hen' };
  let finish!: (row: typeof saved) => void;
  create.mockReturnValue(new Promise<typeof saved>(resolve => { finish = resolve; }));
  writeScoped('member', 'honsgarden-last-hen', 'hen');
  const client = openQuickLog();
  fireEvent.click(screen.getByRole('button', { name: '3' }));
  fireEvent.click(screen.getByRole('button', { name: 'Logga igår istället' }));
  fireEvent.click(screen.getByRole('button', { name: 'Logga 3 ägg från igår' }));
  await waitFor(() => expect(create).toHaveBeenCalledWith(expect.objectContaining({
    date: saved.date, count: 3, hen_id: 'hen',
  })));
  expect(toast).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: '5' }));
  fireEvent.click(screen.getByRole('button', { name: 'Loggar för igår ✓' }));
  await act(async () => { finish(saved); });

  expect(toast).toHaveBeenCalledTimes(1);
  expect(toast).toHaveBeenCalledWith(eggLogReceipt(3, saved.date, false));
  expect(records.checkPersonalRecords).toHaveBeenCalledWith('member', [saved, earlier], saved.date);
  expect(client.getQueryData(['eggs'])).toEqual([saved, earlier]);
  expect(await screen.findByText('Bästa dag någonsin!', undefined, { timeout: 3000 })).toBeInTheDocument();
});

it.each([
  { mode: 'utan uppkoppling', online: false },
  { mode: 'när uppkopplingen bryts under sparning', online: true },
])('köar registreringen och visar ett enda lokalt kvitto $mode', async ({ online }) => {
  create.mockRejectedValue(new TypeError('Failed to fetch'));
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online);
  onlineManager.setOnline(online);
  const client = openQuickLog();
  fireEvent.click(screen.getByRole('button', { name: 'Logga 1 ägg idag' }));

  await waitFor(() => expect(toast).toHaveBeenCalledWith(eggLogReceipt(1, '2026-12-05', true)));
  expect(toast).toHaveBeenCalledTimes(1);
  expect(create).toHaveBeenCalledTimes(online ? 1 : 0);
  expect(enqueue).toHaveBeenCalledTimes(1);
  const [queued] = enqueue.mock.calls[0];
  expect(queued).toMatchObject({ date: '2026-12-05', count: 1, user_id: 'member' });
  const rows = [expect.objectContaining({ client_id: queued.client_id, pending: true, count: 1 }), earlier];
  expect(client.getQueryData(['eggs'])).toEqual(rows);
  expect(records.checkPersonalRecords).toHaveBeenCalledWith('member', rows, queued.date);
});
