import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import SetParentsDialog from './SetParentsDialog';

const db = vi.hoisted(() => ({ from: vi.fn(), update: vi.fn(), single: vi.fn(), toast: vi.fn() }));
vi.mock('@/hooks/use-toast', () => ({ toast: db.toast }));
vi.mock('@/lib/farmScope', () => ({ getFarmUserIds: async () => ['owner'] }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: db.from } }));

beforeEach(() => {
  vi.clearAllMocks();
  db.single.mockResolvedValue({ data: { id: 'duckling' }, error: null });
  db.from.mockImplementation(() => ({
    select() { return this; }, in() { return this; }, neq() { return this; },
    eq() { return this; }, order() { return this; },
    update(row: unknown) { db.update(row); return this; },
    single: db.single,
    range: () => ({ data: [
      { id: 'm', name: 'Alma', species: 'duck', hen_type: 'hen' },
      { id: 'f', name: 'Arne', species: 'duck', hen_type: 'rooster' },
      { id: 'hen', name: 'Greta', species: 'chicken', hen_type: 'hen' },
      { id: 'r', name: 'Sixten', species: 'chicken', hen_type: 'rooster' },
      { id: 'chick', name: 'Liten', species: 'duck', hen_type: 'chick' },
      { id: 'young', name: 'Ung', species: 'duck', hen_type: 'pullet' },
    ], error: null }),
  }));
});

function show(currentMotherId: string | null) {
  const close = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  render(<QueryClientProvider client={client}>
    <SetParentsDialog open onOpenChange={close} henId="duckling" species="duck" currentMotherId={currentMotherId}
      currentFatherId={null} henBirthDate={null} />
  </QueryClientProvider>);
  return { close, invalidate };
}

it('tar bort en gammal artkoppling och visar enbart föräldrar av rätt art och typ', async () => {
  const { close, invalidate } = show('hen');
  const remove = await screen.findByRole('button', { name: 'Ta bort mor' });
  expect(screen.getByRole('button', { name: 'Spara' })).toBeDisabled();
  fireEvent.click(remove);
  expect(screen.queryByText(/Greta|Sixten|Liten|Ung/)).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Alma' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Arne' }));
  fireEvent.click(screen.getByRole('button', { name: 'Spara' }));
  await waitFor(() => expect(close).toHaveBeenCalledWith(false));
  expect(db.update).toHaveBeenCalledWith(expect.objectContaining({ mother_id: null, father_id: 'f' }));
  expect(db.single).toHaveBeenCalledOnce();
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['breeding-values'] });
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['hen-ancestors'] });
});

it('bekräftar aldrig en uppdatering som inte returnerar någon rad', async () => {
  db.single.mockResolvedValue({ data: null, error: null });
  const { close, invalidate } = show(null);
  fireEvent.click(await screen.findByRole('button', { name: 'Alma' }));
  fireEvent.click(screen.getByRole('button', { name: 'Spara' }));
  await waitFor(() => expect(db.toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' })));
  expect(close).not.toHaveBeenCalled();
  expect(invalidate).not.toHaveBeenCalled();
});
