import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import BatchReport from './BatchReport';

const api = vi.hoisted(() => ({ observations: vi.fn(), weeks: vi.fn(), native: vi.fn() }));
vi.mock('./journal', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./journal')>()),
  listObservations: api.observations,
  listWeeks: api.weeks,
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/lib/nativePlatform', () => ({ isNativePlatform: api.native }));

const batch = {
  id: 'secret-id',
  start_date: '2026-03-01',
  outcome_date: '2026-03-22',
  egg_count: 6,
  hatched_count: 4,
  species: 'chicken',
  breed: 'Hedemora',
  incubator_type: 'Maskin A',
  notes: 'Privat kullnamn',
};

function setup(row = batch) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <p>Annan kull</p>
      <BatchReport batch={row} />
    </QueryClientProvider>
  );
}

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const printName = 'Skriv ut eller spara som PDF';

beforeEach(() => {
  vi.clearAllMocks();
  api.native.mockReturnValue(false);
  api.observations.mockResolvedValue([
    {
      hatch_id: batch.id,
      egg_no: 1,
      status: 'hatched',
      photo_path: 'private.jpg',
      note: 'Äggets anteckning',
    },
    { hatch_id: batch.id, egg_no: 1, status: 'uncertain' },
    { hatch_id: batch.id, egg_no: 2, status: 'removed' },
    { hatch_id: 'other', egg_no: 3, status: 'stopped' },
  ]);
  api.weeks.mockResolvedValue([
    { hatch_id: batch.id, week_no: 3, chick_count: 3, temperature_c: null, note: null },
    { hatch_id: batch.id, week_no: 1, chick_count: 4, temperature_c: 32.5, note: 'Privat veckotext' },
    { hatch_id: 'other', week_no: 2, chick_count: 1, temperature_c: null, note: 'Främmande anteckning' },
  ]);
});
afterEach(() => { vi.restoreAllMocks(); });

it('läser på begäran och använder sparat resultat samt senaste markeringen per ägg', async () => {
  const print = vi.spyOn(window, 'print').mockImplementation(() => {});
  setup();
  expect(api.observations).not.toHaveBeenCalled();
  expect(api.weeks).not.toHaveBeenCalled();
  click('Kullrapport');
  const dialog = screen.getByRole('dialog');
  expect(dialog.parentNode).toBe(document.body);
  expect(dialog).toHaveAttribute('data-private-content');
  expect(await within(dialog).findByText('66,7 %')).toBeVisible();
  expect(api.observations).toHaveBeenCalledWith(batch.id);
  expect(api.weeks).toHaveBeenCalledWith(batch.id);
  expect(dialog).toHaveTextContent('Höns · Hedemora · Maskin A');
  expect(dialog).toHaveTextContent('4 av 6 insatta ägg kläcktes');
  expect(dialog).toHaveTextContent('Utan observation4');
  expect(dialog).toHaveTextContent('Kläckt1');
  expect(dialog).not.toHaveTextContent(/Osäkert|Avstannat|Privat|Äggets anteckning|Annan kull/);
  expect(dialog.innerHTML).not.toMatch(/private.jpg|secret-id/);
  expect(screen.getAllByRole('rowheader').map((el) => el.textContent)).toEqual(['1', '3']);
  expect(dialog).toHaveTextContent('32,5 °C');
  fireEvent.click(screen.getByRole('checkbox'));
  expect(dialog).toHaveTextContent('Privat veckotext');
  expect(dialog).toHaveTextContent('Privat kullnamn');
  expect(dialog).not.toHaveTextContent('Främmande anteckning');
  expect(print).not.toHaveBeenCalled();
  click(printName);
  expect(print).toHaveBeenCalledOnce();
  click('Stäng');
  expect(document.querySelector('.hg-batch-report')).toBeNull();
  click('Kullrapport');
  expect(await screen.findByRole('checkbox')).not.toBeChecked();
});

it('skiljer noll kläckta från frånvaro av resultat och kan visas i appen utan utskrift', async () => {
  api.native.mockReturnValue(true);
  api.observations.mockResolvedValue([]);
  api.weeks.mockResolvedValue([]);
  setup({ ...batch, hatched_count: 0 });
  click('Kullrapport');
  expect(await screen.findByText('0 %')).toBeVisible();
  expect(screen.getByText('Inga veckor registrerade.')).toBeVisible();
  expect(screen.getByText(/Öppna kullrapporten i en webbläsare/)).toBeVisible();
  expect(screen.queryByRole('button', { name: printName })).toBeNull();
});

it('visar ingen missvisande procent om äldre data saknas och hanterar utskriftsfel', async () => {
  vi.spyOn(window, 'print').mockImplementation(() => {
    throw new Error('Unsupported');
  });
  setup({ ...batch, egg_count: 0 });
  click('Kullrapport');
  expect(await screen.findByText(/Kläckprocent saknas/)).toBeVisible();
  click(printName);
  expect(screen.getByText(/Öppna kullrapporten i en webbläsare/)).toBeVisible();
});

it('skriver inte ut ofullständig rapport vid nätfel och kan försöka igen', async () => {
  api.weeks.mockRejectedValueOnce(new Error('offline'));
  setup();
  click('Kullrapport');
  expect(await screen.findByRole('alert')).toHaveTextContent(/anslutningen/);
  expect(screen.queryByRole('button', { name: printName })).toBeNull();
  click('Försök igen');
  expect(await screen.findByText('66,7 %')).toBeVisible();
});
