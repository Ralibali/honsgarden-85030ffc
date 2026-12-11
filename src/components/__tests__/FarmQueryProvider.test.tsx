import { render, screen, waitFor } from '@testing-library/react';
import { useQuery } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import FarmQueryProvider from '../FarmQueryProvider';

function Eggs({ read }: { read: () => Promise<string[]> }) {
  const { data, isPending } = useQuery({ queryKey: ['eggs'], queryFn: read });
  return <p>{isPending ? 'Hämtar…' : data?.join(', ')}</p>;
}

function deferred() {
  let finish!: (rows: string[]) => void;
  const read = vi.fn(() => new Promise<string[]>(resolve => { finish = resolve; }));
  return { read, finish: (rows: string[]) => finish(rows) };
}

// Saves account A's egg log in the phone's copy, as a first visit does.
async function visitOnce(rows: string[]) {
  const view = render(<FarmQueryProvider accountId="A"><Eggs read={async () => rows} /></FarmQueryProvider>);
  expect(await screen.findByText(rows.join(', '))).toBeInTheDocument();
  await waitFor(() => expect(localStorage.getItem('honsgarden_rq_cache_v2:A')).toContain(rows.at(-1)), { timeout: 3000 });
  view.unmount();
}

afterEach(() => vi.restoreAllMocks());

it('restores only completed data from the signed-in account and fetches after an account change', async () => {
  localStorage.clear();
  localStorage.setItem('honsgarden_rq_cache_v1', 'legacy');
  const firstRead = vi.fn(async () => ['Gård A']);
  const view = render(<FarmQueryProvider accountId="A"><Eggs read={firstRead} /></FarmQueryProvider>);
  expect(await screen.findByText('Gård A')).toBeInTheDocument();
  expect(localStorage.getItem('honsgarden_rq_cache_v1')).toBeNull();
  await waitFor(() => expect(localStorage.getItem('honsgarden_rq_cache_v2:A')).toContain('Gård A'), { timeout: 3000 });

  const second = deferred();
  view.rerender(<FarmQueryProvider accountId="B"><Eggs read={second.read} /></FarmQueryProvider>);
  expect(screen.queryByText('Gård A')).toBeNull();
  await waitFor(() => expect(second.read).toHaveBeenCalledOnce());
  expect(screen.getByText('Hämtar…')).toBeInTheDocument();
  const snapshot = JSON.parse(localStorage.getItem('honsgarden_rq_cache_v2:B') ?? '{}');
  expect(snapshot.clientState?.queries ?? []).toEqual([]);
  second.finish(['Gård B']);
  expect(await screen.findByText('Gård B')).toBeInTheDocument();
  view.unmount();

  // Back on account A: its own copy at once, never account B's.
  render(<FarmQueryProvider accountId="A"><Eggs read={deferred().read} /></FarmQueryProvider>);
  expect(await screen.findByText('Gård A')).toBeInTheDocument();
  expect(screen.queryByText('Gård B')).toBeNull();
});

it('reads the egg log again when the app opens right after a save', async () => {
  // The copy was saved with the morning's 2 eggs. The 12 eggs saved just before
  // the app closed reached the server, but not the copy.
  localStorage.clear();
  await visitOnce(['2 ägg']);
  const reopen = deferred();
  render(<FarmQueryProvider accountId="A"><Eggs read={reopen.read} /></FarmQueryProvider>);
  expect(await screen.findByText('2 ägg')).toBeInTheDocument();
  await waitFor(() => expect(reopen.read).toHaveBeenCalledOnce());
  reopen.finish(['2 ägg', '12 ägg']);
  expect(await screen.findByText('2 ägg, 12 ägg')).toBeInTheDocument();
});

it('keeps showing the copy without a read when the phone is offline', async () => {
  localStorage.clear();
  await visitOnce(['2 ägg', '12 ägg']);
  vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
  const read = vi.fn(async () => ['fel']);
  render(<FarmQueryProvider accountId="A"><Eggs read={read} /></FarmQueryProvider>);
  expect(await screen.findByText('2 ägg, 12 ägg')).toBeInTheDocument();
  await new Promise(resolve => setTimeout(resolve, 50));
  expect(read).not.toHaveBeenCalled();
  expect(screen.getByText('2 ägg, 12 ägg')).toBeInTheDocument();
});
