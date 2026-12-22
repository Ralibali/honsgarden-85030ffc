import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { onlineManager, QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  complete: vi.fn(),
  uncomplete: vi.fn(),
  haptic: vi.fn(),
  toast: vi.fn(),
  auth: { user: { id: 'u1' } },
}));
vi.mock('@/lib/api', () => ({ api: { completeChore: mocks.complete, uncompleteChore: mocks.uncomplete } }));
vi.mock('@/lib/haptics', () => ({ hapticSuccess: mocks.haptic }));
vi.mock('@/hooks/use-toast', () => ({ toast: mocks.toast }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => mocks.auth }));
vi.mock('@/lib/analytics', () => ({ trackEvent: vi.fn() }));

import TodayChoresInline from '@/components/dashboard/TodayChoresInline';

interface Chore {
  id: string;
  title: string;
  completed: boolean;
  completionId?: string;
  completedBy?: string;
  completedAt?: string;
}
const INITIAL: Chore[] = [
  { id: 'water', title: 'Byt vatten', completed: false },
  { id: 'feed', title: 'Fyll på foder', completed: false },
];
function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function renderChores(initial: Chore[] = INITIAL) {
  let server = initial.map((row) => ({ ...row }));
  const fetchChores = vi.fn(async () => server.map((row) => ({ ...row })));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  function Harness() {
    const { data = [] } = useQuery({ queryKey: ['daily-chores'], queryFn: fetchChores, initialData: initial.map((row) => ({ ...row })) });
    return <TodayChoresInline chores={data} />;
  }
  const view = render(<MemoryRouter><QueryClientProvider client={client}><Harness /></QueryClientProvider></MemoryRouter>);
  return {
    ...view,
    client,
    fetchChores,
    getServer: () => server,
    save: (id: string, completed: boolean) => {
      server = server.map((row) => row.id === id ? {
        ...row,
        completed,
        completionId: completed ? `completion-${id}` : undefined,
        completedBy: completed ? 'Du' : undefined,
        completedAt: completed ? '2026-12-05T08:30:00Z' : undefined,
      } : row);
    },
  };
}

describe('TodayChoresInline', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.user.id = 'u1';
  });

  it('sparar en gång per rad, behåller fokus och kan ångra med serverns kvitto', async () => {
    const save = deferred();
    const view = renderChores([INITIAL[0]]);
    mocks.complete.mockImplementation(async (id: string) => {
      await save.promise;
      view.save(id, true);
    });
    mocks.uncomplete.mockImplementation(async (id: string) => view.save(id, false));

    const checkbox = screen.getByRole('checkbox', { name: 'Bocka av Byt vatten' });
    checkbox.focus();
    fireEvent.click(checkbox);
    fireEvent.click(checkbox);
    await waitFor(() => expect(mocks.complete).toHaveBeenCalledTimes(1));
    expect(checkbox).toBeChecked();
    expect(checkbox).toHaveAttribute('aria-disabled', 'true');
    expect(checkbox).toHaveFocus();
    expect(mocks.haptic).not.toHaveBeenCalled();

    await act(async () => save.resolve());
    await waitFor(() => expect(checkbox).not.toHaveAttribute('aria-disabled'));
    expect(screen.getByText('1 av 1 klara')).toBeInTheDocument();
    expect(screen.getByText(/Du · kl\./)).toBeInTheDocument();
    expect(mocks.haptic).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('checkbox', { name: 'Ångra Byt vatten' }));
    await waitFor(() => expect(mocks.uncomplete).toHaveBeenCalledWith('water', 'completion-water'));
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Bocka av Byt vatten' })).not.toHaveAttribute('aria-disabled'));
    expect(screen.getByText('0 av 1 klara')).toBeInTheDocument();
    expect(mocks.haptic).toHaveBeenCalledTimes(2);
  });

  it('rullar tillbaka bara den misslyckade raden efter en parallell lyckad sparning', async () => {
    const first = deferred();
    const second = deferred();
    const refresh = deferred<Chore[]>();
    const view = renderChores();
    view.fetchChores.mockImplementationOnce(() => refresh.promise);
    mocks.complete.mockImplementation(async (id: string) => {
      await (id === 'water' ? first.promise : second.promise);
      view.save(id, true);
    });

    fireEvent.click(screen.getByRole('checkbox', { name: 'Bocka av Byt vatten' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Bocka av Fyll på foder' }));
    await waitFor(() => expect(mocks.complete).toHaveBeenCalledTimes(2));
    await act(async () => second.resolve());
    await waitFor(() => expect(mocks.haptic).toHaveBeenCalledTimes(1));
    expect(view.fetchChores).not.toHaveBeenCalled();

    await act(async () => first.reject(new Error('Ingen anslutning')));
    await waitFor(() => expect(view.fetchChores).toHaveBeenCalledTimes(1));
    expect(view.client.getQueryData<Chore[]>(['daily-chores'])?.map((row) => row.completed)).toEqual([false, true]);
    expect(screen.getByRole('checkbox', { name: 'Fyll på foder, klar' })).toBeChecked();
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Kunde inte bocka av' }));

    await act(async () => refresh.resolve(view.getServer()));
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Bocka av Byt vatten' })).not.toHaveAttribute('aria-disabled'));
    expect(screen.getByText('1 av 2 klara')).toBeInTheDocument();
    expect(mocks.haptic).toHaveBeenCalledTimes(1);
  });

  it('hämtar serverkvitton även när två sparningar blir klara samtidigt', async () => {
    const save = deferred();
    const view = renderChores();
    mocks.complete.mockImplementation(async (id: string) => { await save.promise; view.save(id, true); });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Bocka av Byt vatten' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Bocka av Fyll på foder' }));
    await waitFor(() => expect(mocks.complete).toHaveBeenCalledTimes(2));
    await act(async () => save.resolve());
    await waitFor(() => expect(screen.getAllByRole('checkbox').every((input) => !input.hasAttribute('aria-disabled'))).toBe(true));
    expect(view.fetchChores).toHaveBeenCalledTimes(1);
    expect(view.client.getQueryData<Chore[]>(['daily-chores'])?.map((row) => row.completionId)).toEqual(['completion-water', 'completion-feed']);
    expect(screen.getByText('2 av 2 klara')).toBeInTheDocument();
  });

  it('återställer både status och vem/tid om ångra misslyckas', async () => {
    const done: Chore = { ...INITIAL[0], completed: true, completionId: 'original', completedBy: 'En gårdsmedlem', completedAt: '2026-12-05T08:30:00Z' };
    const undo = deferred();
    renderChores([done]);
    mocks.uncomplete.mockReturnValue(undo.promise);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Ångra Byt vatten' }));
    await waitFor(() => expect(mocks.uncomplete).toHaveBeenCalledWith('water', 'original'));
    await act(async () => undo.reject(new Error('Kunde inte spara')));
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Ångra Byt vatten' })).toBeChecked());
    expect(screen.getByText(/En gårdsmedlem · kl\./)).toBeInTheDocument();
    expect(mocks.haptic).not.toHaveBeenCalled();
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Kunde inte ångra' }));
  });

  it('visar antalet dolda ogjorda sysslor och öppnar dem direkt på startsidan', () => {
    renderChores(Array.from({ length: 7 }, (_, index) => ({ id: String(index), title: `Syssla ${index + 1}`, completed: index < 5 })));
    expect(screen.getAllByRole('checkbox')).toHaveLength(5);
    expect(screen.getByText('2 kvar')).toBeInTheDocument();
    expect(screen.getByText('5 av 7 klara')).toBeInTheDocument();
    const expand = screen.getByRole('button', { name: 'Visa fler sysslor (2 kvar)' });
    expect(expand).toHaveAttribute('aria-expanded', 'false');
    expect(expand).toHaveAttribute('aria-controls', screen.getByRole('list', { name: 'Dagens sysslor' }).id);
    fireEvent.click(expand);
    expect(screen.getAllByRole('checkbox')).toHaveLength(7);
    expect(screen.getByRole('checkbox', { name: 'Bocka av Syssla 6' })).toBeVisible();
    expect(screen.getByRole('checkbox', { name: 'Bocka av Syssla 7' })).toBeVisible();
    const collapse = screen.getByRole('button', { name: 'Visa färre sysslor' });
    expect(collapse).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(collapse);
    expect(screen.getAllByRole('checkbox')).toHaveLength(5);
    expect(screen.getByRole('link', { name: 'Hantera sysslor' })).toHaveAttribute('href', '/app/tasks');
    expect(mocks.complete).not.toHaveBeenCalled();
  });

  it('behåller en expanderad sysslas plats och fokus under sparning och ångra', async () => {
    const save = deferred();
    const view = renderChores(Array.from({ length: 7 }, (_, index) => ({
      id: String(index), title: `Syssla ${index + 1}`, completed: index < 5, completionId: index < 5 ? `completion-${index}` : undefined,
    })));
    mocks.complete.mockImplementation(async (id: string) => { await save.promise; view.save(id, true); });
    mocks.uncomplete.mockImplementation(async (id: string) => view.save(id, false));
    fireEvent.click(screen.getByRole('button', { name: 'Visa fler sysslor (2 kvar)' }));
    const order = screen.getAllByRole('checkbox');
    const sixth = screen.getByRole('checkbox', { name: 'Bocka av Syssla 6' });
    sixth.focus();
    fireEvent.click(sixth);
    await waitFor(() => expect(mocks.complete).toHaveBeenCalledWith('5'));
    expect(screen.getAllByRole('checkbox')).toEqual(order);
    expect(sixth).toHaveFocus();
    expect(sixth).toHaveAttribute('aria-disabled', 'true');

    await act(async () => save.resolve());
    await waitFor(() => expect(sixth).not.toHaveAttribute('aria-disabled'));
    expect(screen.getAllByRole('checkbox')).toEqual(order);
    expect(sixth).toHaveFocus();
    expect(screen.getByText('1 kvar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Visa färre sysslor' })).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Ångra Syssla 6' }));
    await waitFor(() => expect(mocks.uncomplete).toHaveBeenCalledWith('5', 'completion-5'));
    await waitFor(() => expect(sixth).not.toHaveAttribute('aria-disabled'));
    expect(sixth).not.toBeChecked();
    expect(sixth).toHaveFocus();
    expect(screen.getAllByRole('checkbox')).toEqual(order);
    fireEvent.click(screen.getByRole('button', { name: 'Visa färre sysslor' }));
    expect(screen.getByRole('button', { name: 'Visa fler sysslor (2 kvar)' })).toBeVisible();
  });

  it('erbjuder även dolda klara sysslor utan att påstå att något återstår', () => {
    renderChores(Array.from({ length: 6 }, (_, index) => ({ id: String(index), title: `Syssla ${index + 1}`, completed: true, completionId: `done-${index}` })));
    expect(screen.getByText('Alla klara')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Visa alla 6 sysslor' }));
    expect(screen.getByRole('checkbox', { name: 'Ångra Syssla 6' })).toBeVisible();
    expect(screen.getAllByRole('checkbox')).toHaveLength(6);
  });

  it('ger ett offlinebesked och återställer raden utan att lämna en pausad mutation', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    onlineManager.setOnline(false);
    try {
      const { client } = renderChores([INITIAL[0]]);
      fireEvent.click(screen.getByRole('checkbox', { name: 'Bocka av Byt vatten' }));
      await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ description: 'Du är offline. Anslut till internet och försök igen.' })));
      expect(screen.getByRole('checkbox', { name: 'Bocka av Byt vatten' })).not.toBeChecked();
      expect(screen.getByRole('checkbox')).not.toHaveAttribute('aria-disabled');
      expect(client.getMutationCache().getAll().every((mutation) => !mutation.state.isPaused)).toBe(true);
      expect(mocks.complete).not.toHaveBeenCalled();
      expect(mocks.haptic).not.toHaveBeenCalled();
    } finally {
      online.mockRestore();
      onlineManager.setOnline(true);
    }
  });

  it('erbjuder inte ångra utan kvitto på riktiga data, men demon kan ångras', async () => {
    const done = { ...INITIAL[0], completed: true };
    const first = renderChores([done]);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Byt vatten, klar' }));
    expect(mocks.uncomplete).not.toHaveBeenCalled();
    expect(screen.getByRole('checkbox')).toHaveAttribute('aria-readonly', 'true');
    expect(screen.queryByText('Ångra')).not.toBeInTheDocument();
    first.unmount();

    mocks.auth.user.id = 'demo-user';
    const demo = renderChores([done]);
    mocks.uncomplete.mockImplementation(async (id: string) => demo.save(id, false));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Ångra Byt vatten' }));
    await waitFor(() => expect(mocks.uncomplete).toHaveBeenCalledWith('water', undefined));
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Bocka av Byt vatten' })).not.toBeChecked());
  });
});
