import { beforeEach, describe, it, vi, expect } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Hatching from '../Hatching';
import { readToolDraft, storeToolDraft } from '@/lib/tools/resultDraft';

const f = vi.hoisted(() => ({
  rows: vi.fn(),
  parents: vi.fn(),
  pair: vi.fn(),
  toast: vi.fn(),
  start: vi.fn(),
  edit: vi.fn(),
  load: vi.fn(),
  rpc: vi.fn(),
  list: vi.fn(),
  remove: vi.fn(),
  deleteBatch: vi.fn(),
}));
vi.mock('@/components/affiliate/AffiliateProductStrip', () => ({ default: () => null }));
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'myself', subscription_status: 'free' } }),
}));
vi.mock('@/lib/datetime', () => ({ todayInTz: () => '2026-12-19' }));
vi.mock('@/hooks/use-toast', () => ({ toast: f.toast }));
vi.mock('@/lib/api', () => ({
  api: {
    getHatchings: f.load,
    createHatching: f.start,
    updateHatching: f.edit,
    deleteHatching: f.deleteBatch,
    getHens: f.parents,
    getFlocks: () => [],
  },
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: f.rpc,
    from: (table: string) => ({
      select() {
        return this;
      },
      eq() {
        return this;
      },
      order() {
        return this;
      },
      single: f.pair,
      range() {
        return { data: table === 'hatch_observations' ? f.rows() : [] };
      },
    }),
    storage: { from: () => ({ list: f.list, remove: f.remove }) },
  },
}));
const batch = {
  id: 'h1',
  user_id: 'myself',
  species: 'goose',
  egg_count: 12,
  start_date: '2026-11-20',
  status: 'incubating',
  notes: 'November',
};
function mount(search = '') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/app/avel?tab=hatching' + search]}>
      <QueryClientProvider client={client}>
        <Hatching />
      </QueryClientProvider>
    </MemoryRouter>
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  f.rows.mockReturnValue([]);
  f.parents.mockReturnValue([]);
  f.pair.mockResolvedValue({ data: { name: 'Gässen', hen_ids: ['a', 'b'], rooster_id: 'd' }, error: null });
  f.rpc.mockResolvedValue({ data: false, error: null });
  f.load.mockResolvedValue([batch]);
  f.start.mockResolvedValue(batch);
});
it('låter den första gratiskullen fortsätta efter dag 7 och lämnar uppgraderingen till nästa kull', async () => {
  mount();
  expect(await screen.findByText('Inom beräknad kläckperiod')).toBeInTheDocument();
  expect(await screen.findByRole('link', { name: 'Starta fler med Plus' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Ny kull' })).toBeNull();
  fireEvent.click(screen.getByText('Registrera kläckresultat'));
  fireEvent.change(screen.getByLabelText('Antal kläckta'), { target: { value: '4' } });
  fireEvent.click(screen.getByText('Spara kläckresultat'));
  await waitFor(() =>
    expect(f.rpc).toHaveBeenCalledWith(
      'confirm_hatch_outcome',
      expect.objectContaining({ p_id: 'h1', p_count: 4, p_add_birds: true })
    )
  );
});
it('tar med datum och art, och skapar en kull först på användarens begäran', async () => {
  f.load.mockResolvedValue([]);
  f.rpc.mockResolvedValue({ data: true, error: null });
  const id = storeToolDraft({ kind: 'hatching', species: 'muscovy', startDate: '2026-12-19' });
  mount('&draft=' + id);
  expect(await screen.findByLabelText('Startdatum')).toHaveValue('2026-12-19');
  expect(screen.getByRole('combobox', { name: /Art/ })).toHaveValue('muscovy');
  expect(f.start).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Antal ägg'), { target: { value: '8' } });
  fireEvent.click(screen.getByText('Spara kull'));
  await waitFor(() =>
    expect(f.start).toHaveBeenCalledWith(
      expect.objectContaining({
        species: 'muscovy',
        start_date: '2026-12-19',
        expected_hatch_date: '2027-01-23',
        egg_count: 8,
      })
    )
  );
  await waitFor(() => expect(readToolDraft(id)).toBeNull());
});
it('stänger inte ute läsare men döljer redigering och borttagning på delad kull', async () => {
  f.load.mockResolvedValue([{ ...batch, user_id: 'another' }]);
  mount();
  expect(await screen.findByText('Äggkarta')).toBeVisible();
  expect(screen.queryByText('Registrera kläckresultat')).toBeNull();
  expect(screen.queryByLabelText('Ta bort November')).toBeNull();
});
it('tar bort enbart tillhörande foton efter bekräftad radering av kullen', async () => {
  const file = crypto.randomUUID() + '.jpg';
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  f.deleteBatch.mockResolvedValue(undefined);
  f.list.mockResolvedValueOnce({ data: [{ name: file }] }).mockResolvedValueOnce({ data: [] });
  f.remove.mockResolvedValue({ error: null });
  mount();
  fireEvent.click(await screen.findByLabelText('Ta bort November'));
  await waitFor(() => expect(f.remove).toHaveBeenCalledWith(['myself/h1/' + file]));
  expect(f.deleteBatch.mock.invocationCallOrder[0]).toBeLessThan(f.remove.mock.invocationCallOrder[0]);
  vi.restoreAllMocks();
});
it('sätter gränser utifrån senaste status per ägg och låter osedda ägg räknas manuellt', async () => {
  f.rows.mockReturnValue([
    { egg_no: 1, status: 'hatched', observed_on: '2026-12-19' },
    { egg_no: 1, status: 'removed', observed_on: '2026-12-18' },
    { egg_no: 2, status: 'removed', observed_on: '2026-12-18' },
  ]);
  mount();
  fireEvent.click(await screen.findByText('Registrera kläckresultat'));
  fireEvent.click(await screen.findByText('Använd 1 kläckt ägg från äggkartan'));
  const count = screen.getByLabelText('Antal kläckta');
  const save = screen.getByText('Spara kläckresultat');
  expect(count).toHaveValue(1);
  expect(count).toHaveAttribute('min', '1');
  expect(count).toHaveAttribute('max', '11');
  for (const value of ['0', '12']) {
    fireEvent.change(count, { target: { value } });
    expect(save).toBeDisabled();
    expect(screen.getByText(/Ange mellan 1 och 11/)).toBeVisible();
  }
  fireEvent.change(count, { target: { value: '11' } });
  expect(save).toBeEnabled();
  fireEvent.change(screen.getByLabelText('Resultatdatum'), { target: { value: '2026-12-18' } });
  expect(screen.getByText(/observationer efter/)).toBeVisible();
});
it.each([1, 2])('hämtar bara entydiga föräldrar med %i honor i avelsparet', async (size) => {
  f.load.mockResolvedValue([{ ...batch, breeding_pair_id: 'p' }]);
  f.pair.mockResolvedValue({
    data: { name: 'Gässen', hen_ids: ['a', 'b'].slice(0, size), rooster_id: 'd' },
    error: null,
  });
  const base = { species: 'goose', hen_type: 'hen', user_id: 'myself', birth_date: null };
  f.parents.mockReturnValue([
    { ...base, id: 'a', name: 'Alfa' },
    { ...base, id: 'b', name: 'Beta' },
    { ...base, id: 'c', name: 'Utomstående' },
    { ...base, id: 'd', name: 'Delta', hen_type: 'rooster' },
  ]);
  mount();
  fireEvent.click(await screen.findByText('Registrera kläckresultat'));
  fireEvent.change(screen.getByLabelText('Antal kläckta'), { target: { value: '3' } });
  fireEvent.click(await screen.findByText(/från avelsparet/));
  expect(screen.queryByRole('option', { name: 'Utomstående' })).toBeNull();
  expect(screen.getByRole('combobox', { name: /Moder/ })).toHaveValue(size === 1 ? 'a' : '');
  expect(screen.getByRole('combobox', { name: /Fader/ })).toHaveValue('d');
  fireEvent.click(screen.getByText('Spara kläckresultat'));
  await waitFor(() =>
    expect(f.rpc).toHaveBeenCalledWith(
      'confirm_hatch_outcome',
      expect.objectContaining({ p_mother: size === 1 ? 'a' : null, p_father: 'd' })
    )
  );
});
it('visar en konflikt och hämtar det resultat en annan redaktör sparat', async () => {
  mount();
  fireEvent.click(await screen.findByText('Registrera kläckresultat'));
  fireEvent.change(screen.getByLabelText('Antal kläckta'), { target: { value: '0' } });
  f.rpc.mockResolvedValueOnce({ error: { code: 'P4001', message: 'Kullen har redan ett annat resultat.' } });
  fireEvent.click(screen.getByText('Spara kläckresultat'));
  await waitFor(() =>
    expect(f.toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: expect.stringMatching(/annat resultat/) })
    )
  );
  await waitFor(() => expect(f.load).toHaveBeenCalledTimes(2));
});
it('hämtar uppdaterad äggkarta efter konflikt med en ny observation', async () => {
  mount();
  fireEvent.click(await screen.findByText('Registrera kläckresultat'));
  fireEvent.change(screen.getByLabelText('Antal kläckta'), { target: { value: '0' } });
  await waitFor(() => expect(f.rows).toHaveBeenCalled());
  f.rows.mockReturnValue([{ egg_no: 3, status: 'hatched', observed_on: '2026-12-19' }]);
  f.rpc.mockResolvedValueOnce({ error: { code: 'P4002', message: 'Kontrollera resultatet.' } });
  fireEvent.click(screen.getByText('Spara kläckresultat'));
  expect(await screen.findByText(/Ange mellan 1 och 12/)).toBeVisible();
  expect(screen.getByText('Spara kläckresultat')).toBeDisabled();
});
describe('ändra en pågående kull', () => {
  const saved = {
    ...batch,
    breed: 'Skånegås',
    incubator_type: 'Brinsea',
    breeding_pair_id: 'p',
    expected_hatch_date: '2026-12-22',
    updated_at: '2026-12-01T10:00:00.123456+00:00',
  };
  const unchanged = {
    notes: 'November',
    species: 'goose',
    egg_count: 12,
    start_date: '2026-11-20',
    breed: 'Skånegås',
    incubator_type: 'Brinsea',
    breeding_pair_id: 'p',
  };
  beforeEach(() => {
    f.load.mockResolvedValue([saved]);
    f.edit.mockResolvedValue(undefined);
  });

  it('fyller i det som finns och ändrar bara det som skrivs', async () => {
    mount();
    fireEvent.click(await screen.findByLabelText('Ändra November'));
    const form = within(screen.getByRole('dialog', { name: 'Ändra kull' }));
    // Eget beräknat datum, inte artens standard.
    expect(form.getByText(/22 dec/)).toBeVisible();
    fireEvent.change(form.getByLabelText('Antal ägg'), { target: { value: '9' } });
    fireEvent.click(form.getByText('Spara kull'));
    await waitFor(() => expect(f.edit).toHaveBeenCalledWith(saved, { ...unchanged, egg_count: 9 }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(f.start).not.toHaveBeenCalled();
  });

  it('släpper avelsparet när arten ändras och räknar om datumet', async () => {
    mount();
    fireEvent.click(await screen.findByLabelText('Ändra November'));
    fireEvent.change(screen.getByRole('combobox', { name: /Art/ }), { target: { value: 'duck' } });
    expect(screen.getByText(/18 dec/)).toBeVisible();
    fireEvent.click(screen.getByText('Spara kull'));
    await waitFor(() =>
      expect(f.edit).toHaveBeenCalledWith(saved, { ...unchanged, species: 'duck', breeding_pair_id: null })
    );
  });

  it('hittar inte på uppgifter som saknas i en äldre kull', async () => {
    const legacy = {
      ...saved,
      incubator_type: null,
      breed: null,
      breeding_pair_id: null,
      notes: 'x'.repeat(200),
    };
    f.load.mockResolvedValue([legacy]);
    mount();
    fireEvent.click(await screen.findByLabelText(/^Ändra x/));
    expect(screen.getByRole('combobox', { name: /Ruvning/ })).toHaveDisplayValue('Inte angivet');
    fireEvent.click(screen.getByText('Spara kull'));
    await waitFor(() =>
      expect(f.edit).toHaveBeenCalledWith(legacy, {
        ...unchanged,
        notes: 'x'.repeat(200),
        incubator_type: null,
        breed: null,
        breeding_pair_id: null,
      })
    );
  });

  it('jämför med det som visades när formuläret öppnades och behåller texten vid konflikt', async () => {
    mount();
    fireEvent.click(await screen.findByLabelText('Ändra November'));
    f.load.mockResolvedValue([{ ...saved, egg_count: 14, updated_at: 'nyare' }]);
    f.edit.mockRejectedValue(new Error('Någon annan har ändrat kullen. Stäng och öppna den igen.'));
    fireEvent.change(screen.getByLabelText('Kullens namn'), { target: { value: 'Julkullen' } });
    fireEvent.click(screen.getByText('Spara kull'));
    expect(await screen.findByText(/Någon annan har ändrat kullen/)).toBeVisible();
    await waitFor(() => expect(f.load).toHaveBeenCalledTimes(2));
    expect(screen.getByLabelText('Kullens namn')).toHaveValue('Julkullen');
    fireEvent.click(screen.getByText('Spara kull'));
    await waitFor(() => expect(f.edit).toHaveBeenCalledTimes(2));
    expect(f.edit.mock.calls[1][0]).toEqual(saved);
  });

  it('erbjuds inte läsare', async () => {
    f.load.mockResolvedValue([{ ...saved, user_id: 'another' }]);
    mount();
    await screen.findByText('Äggkarta');
    expect(screen.queryByLabelText('Ändra November')).toBeNull();
  });
});

describe('ändra resultat', () => {
  const done = {
    ...batch,
    status: 'hatched',
    hatched_count: 3,
    outcome_date: '2026-12-18',
    outcome_session_id: 's',
  };
  const chick = (id: string) => ({ id, name: id, user_id: 'myself', hatch_session_id: 's' });
  const seen = { p_id: 'h1', p_previous_count: 3, p_previous_day: '2026-12-18' };
  const open = async () => {
    mount();
    fireEvent.click(await screen.findByText('Ändra resultat'));
    const dialog = within(await screen.findByRole('dialog', { name: 'Ändra resultat' }));
    await waitFor(() => expect(dialog.getByText('Öppna ruvningen igen')).toBeEnabled());
    return dialog;
  };
  beforeEach(() => {
    f.load.mockResolvedValue([done]);
    f.parents.mockReturnValue(['a', 'b', 'c'].map(chick));
  });

  it('lägger till sena kläckare med profiler som första gången', async () => {
    const dialog = await open();
    expect(dialog.getByText('Spara')).toBeDisabled();
    fireEvent.change(dialog.getByLabelText('Antal kläckta'), { target: { value: '5' } });
    expect(dialog.getByLabelText('Lägg till 2 profiler')).toBeChecked();
    fireEvent.click(dialog.getByText('Spara'));
    await waitFor(() =>
      expect(f.rpc).toHaveBeenCalledWith('correct_hatch_outcome', {
        ...seen,
        p_count: 5,
        p_day: '2026-12-18',
        p_add_birds: true,
      })
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('skapar inga profiler om kullen sparades utan', async () => {
    f.parents.mockReturnValue([]);
    const dialog = await open();
    fireEvent.change(dialog.getByLabelText('Antal kläckta'), { target: { value: '4' } });
    expect(dialog.getByLabelText('Lägg till 1 profil')).not.toBeChecked();
    fireEvent.click(dialog.getByText('Spara'));
    await waitFor(() =>
      expect(f.rpc).toHaveBeenCalledWith(
        'correct_hatch_outcome',
        expect.objectContaining({ p_count: 4, p_add_birds: false })
      )
    );
  });

  it('säger hur många profiler som försvinner och visar varför databasen säger nej', async () => {
    const dialog = await open();
    fireEvent.change(dialog.getByLabelText('Antal kläckta'), { target: { value: '1' } });
    expect(dialog.getByText('2 profiler utan egna uppgifter tas bort.')).toBeVisible();
    f.rpc.mockResolvedValueOnce({ error: { code: 'P4004', message: 'Du har fler kycklingprofiler.' } });
    fireEvent.click(dialog.getByText('Spara'));
    expect(await dialog.findByRole('alert')).toHaveTextContent('Du har fler kycklingprofiler.');
    expect(dialog.getByLabelText('Antal kläckta')).toHaveValue(1);
    for (const value of ['', '-1', '13', '1.5']) {
      fireEvent.change(dialog.getByLabelText('Antal kläckta'), { target: { value } });
      expect(dialog.getByText('Spara')).toBeDisabled();
    }
  });

  it('öppnar ruvningen igen först efter en egen bekräftelse', async () => {
    const dialog = await open();
    fireEvent.click(dialog.getByText('Öppna ruvningen igen'));
    expect(dialog.getByText(/Resultatet och 3 profiler tas bort/)).toBeVisible();
    fireEvent.click(dialog.getByText('Behåll'));
    expect(f.rpc).not.toHaveBeenCalledWith('reopen_hatch', expect.anything());
    fireEvent.click(dialog.getByText('Öppna ruvningen igen'));
    fireEvent.click(dialog.getByText('Ta bort resultatet'));
    await waitFor(() => expect(f.rpc).toHaveBeenCalledWith('reopen_hatch', seen));
    await waitFor(() => expect(f.toast).toHaveBeenCalledWith({ title: 'Ruvningen är öppen igen' }));
  });

  it('visas bara för den som får ändra och när det finns ett resultat med datum', async () => {
    f.load.mockResolvedValue([
      { ...done, user_id: 'another' },
      { ...done, id: 'h2', outcome_date: null },
    ]);
    mount();
    expect(await screen.findAllByText('Kullrapport')).toHaveLength(2);
    expect(screen.queryByText('Ändra resultat')).toBeNull();
  });
});
