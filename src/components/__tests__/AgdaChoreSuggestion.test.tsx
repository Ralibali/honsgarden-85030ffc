import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Agda from '@/pages/Agda';
import DailyTasks from '@/pages/DailyTasks';
import { prepareAgdaChore, readAgdaChore, suggestAgdaChore } from '@/lib/agdaChore';

const farm = vi.hoisted(() => ({
  getEggs: vi.fn(), getDailyChores: vi.fn(), createChore: vi.fn(), history: '',
  user: { id: 'alice', subscription_status: 'premium' },
}));
vi.mock('@/lib/api', () => ({ api: farm }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: farm.user }) }));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/components/SharedCareHistory', () => ({ default: () => null }));
vi.mock('@/components/PremiumGate', () => ({ PremiumGate: () => null }));
vi.mock('@/components/PageHeader', () => ({ default: () => null }));
vi.mock('@/lib/userScopedStorage', () => ({
  readScoped: () => farm.history, writeScoped: vi.fn(), removeScoped: vi.fn(),
}));
vi.mock('@/lib/datetime', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/datetime')>(), todayLocal: () => '2026-12-18',
}));

const today = '2026-12-18';
const rows = Array.from({ length: 14 }, (_, i) => ({
  date: '2026-12-' + String(17 - i).padStart(2, '0'), count: 5,
}));
const gap = rows.filter(row => row.date !== '2026-12-16');
const title = 'Kontrollera äggplocket den 16 december 2026';
const client = () => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });

function openAgda() {
  const instance = client();
  render(
    <QueryClientProvider client={instance}>
      <MemoryRouter initialEntries={['/app/agda']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route path="/app/agda" element={<Agda />} />
          <Route path="/app/tasks" element={<DailyTasks />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
  return instance;
}

beforeEach(() => {
  vi.clearAllMocks();
  farm.getEggs.mockResolvedValue(gap);
  farm.getDailyChores.mockResolvedValue([]);
  farm.createChore.mockResolvedValue({});
  farm.history = '';
  farm.user.subscription_status = 'premium';
});

describe('Agdas gårdsförslag', () => {
  it('föreslår en lucka med datum, utan att förväxla nya gårdar eller nollor med luckor', () => {
    expect(suggestAgdaChore(gap, [], today)).toMatchObject({ title, eggDate: '2026-12-16' });
    expect(suggestAgdaChore([rows[0]], [], today)).toBeNull();
    expect(suggestAgdaChore([], [], today)).toBeNull();
    for (const count of [0, null, -1]) {
      expect(suggestAgdaChore([...gap, { date: '2026-12-16', count }], [], today)).toBeNull();
    }
  });

  it('föreslår avstämning vid tydlig skillnad enbart för jämförbara, synkade veckor', () => {
    const drop = rows.map((row, i) => ({ ...row, count: i < 7 ? 2 : 5 }));
    const suggestion = suggestAgdaChore(drop, [], today);
    expect(suggestion?.reason).toContain('14 ägg mot 35');
    expect(suggestion?.eggDate).toBeUndefined();
    expect(suggestAgdaChore([{ ...drop[0], pending: true }, ...drop.slice(1)], [], today)).toBeNull();
    expect(suggestAgdaChore(drop.slice(1), [], today)?.reason).not.toContain('35');
  });

  it('undviker dubbletter och visar först den äldsta öppna sysslan som förfallit', () => {
    const existing = { title: '  ' + title.toUpperCase(), completed: true };
    expect(suggestAgdaChore(gap, [existing], today)).toBeNull();
    expect(suggestAgdaChore(rows, [
      { title: 'Klar', completed: true, next_due_at: '2026-12-15' },
      { title: 'Senare', completed: false, next_due_at: '2026-12-20' },
      { title: 'Idag', completed: false, next_due_at: today },
      { title: 'Igår', completed: false, next_due_at: '2026-12-17' },
    ], today)).toMatchObject({ title: 'Igår', existing: true });
  });

  it('öppnar en redigerbar engångssyssla och sparar först på uttryckligt val', async () => {
    const instance = openAgda();
    expect(await screen.findByRole('link', { name: 'Öppna Äggboken' }))
      .toHaveAttribute('href', '/app/eggs?log=1&date=2026-12-16');
    fireEvent.click(screen.getByRole('button', { name: 'Förbered syssla' }));
    const input = await screen.findByRole('textbox', { name: 'Ny syssla' });
    expect(input).toHaveValue(title);
    expect(readAgdaChore(instance)).toBe('');
    fireEvent.change(input, { target: { value: 'Räkna plocken tillsammans' } });
    expect(farm.createChore).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Lägg till' }));
    await waitFor(() => expect(farm.createChore).toHaveBeenCalledTimes(1));
    expect(farm.createChore).toHaveBeenCalledWith('Räkna plocken tillsammans', undefined,
      expect.objectContaining({ recurrence: 'none', reminder_enabled: false }));
    await waitFor(() => expect(input).toHaveValue(''));
  });

  it('avbryter utan att skriva och återanvänder aldrig utkastet', async () => {
    const instance = openAgda();
    fireEvent.click(await screen.findByRole('button', { name: 'Förbered syssla' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Avbryt' }));
    expect(screen.getByRole('textbox', { name: 'Ny syssla' })).toHaveValue('');
    expect(farm.createChore).not.toHaveBeenCalled();
    expect(readAgdaChore(instance)).toBe('');
  });

  it('följer upp en fråga om ägg i samtalet', async () => {
    farm.history = JSON.stringify([{ role: 'user', content: 'Hur många ägg?' }, { role: 'assistant', content: 'Låt oss se.' }]);
    openAgda();
    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(farm.createChore).not.toHaveBeenCalled();
  });

  it('låter en akut hälsofråga ha företräde', () => {
    farm.history = JSON.stringify([{ role: 'user', content: 'Hon blöder efter ett ägg', healthUrgency: 'urgent' },
      { role: 'assistant', content: 'Kontakta veterinär direkt.' }]);
    openAgda();
    expect(screen.getByRole('note')).toBeInTheDocument();
    expect(farm.getEggs).not.toHaveBeenCalled();
  });

  it('hämtar inga gårdsuppgifter i förhandsvisningen utan Plus', () => {
    farm.user.subscription_status = 'free';
    openAgda();
    expect(farm.getEggs).not.toHaveBeenCalled();
    expect(farm.getDailyChores).not.toHaveBeenCalled();
  });

  it('avstår när uppgifter inte går att läsa', async () => {
    farm.getDailyChores.mockRejectedValue(new Error('offline'));
    const instance = openAgda();
    await waitFor(() => expect(instance.getQueryState(['daily-chores'])?.status).toBe('error'));
    expect(screen.queryByLabelText('Agdas förslag')).toBeNull();
    expect(farm.createChore).not.toHaveBeenCalled();
  });

  it('lämnar aldrig ett förslag till annat konto eller efter att luckan fyllts', () => {
    const a = client(), b = client();
    for (const store of [a, b]) {
      store.setQueryData(['eggs'], gap);
      store.setQueryData(['daily-chores'], []);
    }
    prepareAgdaChore(a, title);
    expect(readAgdaChore(a)).toBe(title);
    expect(readAgdaChore(b)).toBe('');
    a.setQueryData(['eggs'], rows);
    expect(readAgdaChore(a)).toBe('');
  });
});
