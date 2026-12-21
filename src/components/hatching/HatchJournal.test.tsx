import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import HatchJournal from './HatchJournal';
import { currentWeek, getPhoto, validPhoto, type Observation, type Batch, type Week } from './journal';

const api = vi.hoisted(() => ({
  observations: [] as Observation[],
  weeks: [] as Week[],
  insert: vi.fn(),
  upsert: vi.fn(),
  rpc: vi.fn(),
  createWeek: vi.fn(),
  updateWeek: vi.fn(),
  read: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
  download: vi.fn(),
}));
vi.mock('@/lib/datetime', () => ({ todayInTz: () => '2026-03-30' }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: api.rpc,
    from: (table: string) => ({
      upsert: api.upsert,
      insert: table === 'hatch_weeks' ? api.createWeek : api.insert,
      update: api.updateWeek,
      select() {
        api.read(table);
        return this;
      },
      eq() {
        return this;
      },
      order() {
        return table === 'hatch_weeks' ? { data: [...api.weeks] } : this;
      },
      range(start: number, end: number) {
        return { data: api.observations.slice(start, end + 1) };
      },
    }),
    storage: { from: () => ({ upload: api.upload, remove: api.remove, download: api.download }) },
  },
}));

const batch: Batch = {
  id: 'kull',
  user_id: 'owner',
  start_date: '2026-03-06',
  egg_count: 7,
  status: 'incubating',
};
const hatched: Batch = { ...batch, status: 'hatched', outcome_date: '2026-03-23', hatched_count: 4 };
const egg: Observation = {
  id: 'first',
  hatch_id: batch.id,
  egg_no: 5,
  status: 'uncertain',
  observed_on: '2026-03-13',
  note: 'Svårt att se',
  photo_path: null,
  created_at: '2026-03-13T16:00:00Z',
};

function setup(row = batch, readOnly = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <HatchJournal batch={row} readOnly={readOnly} />
    </QueryClientProvider>
  );
  return client;
}

const savedWeek: Week = {
  hatch_id: 'kull',
  week_no: 2,
  chick_count: 3,
  temperature_c: 29,
  note: 'Pigga',
  updated_at: '2026-03-30T08:13:31.123456+00:00',
};
const newerWeek: Week = {
  ...savedWeek,
  chick_count: 2,
  temperature_c: 26.5,
  note: 'Flyttade två',
  updated_at: '2026-03-30T08:13:31.123457+00:00',
};

function weekWrite(values: Partial<Week>, insert: boolean) {
  const filters: Partial<Week> = {};
  return {
    eq(field: string, value: string | number) {
      Object.assign(filters, { [field]: value });
      return this;
    },
    select() {
      return this;
    },
    single() {
      const key = insert ? values : filters;
      const old = api.weeks.find((week) => week.hatch_id === key.hatch_id && week.week_no === key.week_no);
      if (insert && old) return { error: { code: '23505' } };
      if (!insert && (!old || old.updated_at !== filters.updated_at)) return { error: { code: 'PGRST116' } };
      const row = { ...old, ...values, updated_at: '2026-03-30T08:14:00.555555+00:00' } as Week;
      api.weeks = [row, ...api.weeks.filter((week) => week !== old)];
      return { data: row, error: null };
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  api.observations = [egg];
  api.weeks = [];
  api.insert.mockImplementation((row) => {
    api.observations.unshift({ ...row, created_at: '2026-03-30T12:00:00Z' });
    return { error: null };
  });
  api.upsert.mockImplementation((rows: Observation[]) => {
    const added = rows.filter((row) => !api.observations.some((old) => old.id === row.id));
    api.observations.unshift(...added.map((row) => ({ ...row, created_at: '2026-03-30T12:00:00Z' })));
    return { error: null };
  });
  api.createWeek.mockImplementation((row) => weekWrite(row, true));
  api.updateWeek.mockImplementation((row) => weekWrite(row, false));
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const showMap = async () => {
  click('Äggkarta');
  await screen.findByRole('button', { name: 'Ägg 5, Osäkert' });
};

describe('Äggkarta', () => {
  it('hämtar först vid öppning, sparar en ny observation och går till nästa ägg', async () => {
    setup();
    expect(api.read).not.toHaveBeenCalled();
    await showMap();
    click('Ägg 5, Osäkert');
    expect(screen.getByText('Svårt att se')).toBeInTheDocument();
    expect(screen.getByLabelText('Datum')).toHaveAttribute('min', batch.start_date);
    expect(screen.getByLabelText('Datum')).toHaveAttribute('max', '2026-03-30');
    fireEvent.change(screen.getByLabelText('Datum'), { target: { value: '2026-03-29' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Utvecklas' }));
    fireEvent.change(screen.getByLabelText('Anteckning'), { target: { value: ' Tydligt nu ' } });
    click('Spara och nästa');
    await screen.findByRole('heading', { name: 'Ägg 6' });
    expect(api.insert).toHaveBeenCalledTimes(1);
    expect(api.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        hatch_id: 'kull',
        egg_no: 5,
        status: 'developing',
        observed_on: '2026-03-29',
        note: 'Tydligt nu',
        photo_path: null,
      })
    );
    expect(screen.getByLabelText('Datum')).toHaveValue('2026-03-29');
    expect(screen.getByLabelText('Anteckning')).toHaveValue('');
    click('Stäng');
    click('Ägg 5, Utvecklas');
    expect(screen.getByLabelText('Datum')).toHaveValue('2026-03-30');
    const history = within(screen.getByRole('list', { name: 'Historik' })).getAllByRole('listitem');
    expect(history[0]).toHaveTextContent('Tydligt nu');
    expect(history[1]).toHaveTextContent('Svårt att se');
  });

  it.each([
    [batch, true],
    [hatched, false],
    [{ ...batch, start_date: '2026-03-31' }, false],
  ] as const)(
    'visar endast historik för läsbehörighet, avslutade och framtida kullar',
    async (row, viewer) => {
      setup(row, viewer);
      await showMap();
      expect(screen.queryByRole('button', { name: 'Markera flera ägg' })).not.toBeInTheDocument();
      click('Ägg 5, Osäkert');
      expect(screen.queryByLabelText('Anteckning')).not.toBeInTheDocument();
      expect(screen.getByText('Svårt att se')).toBeVisible();
    }
  );

  it('låter en stor kull filtreras och bläddras utan att numren flyttas', async () => {
    setup({ ...batch, egg_count: 1000 });
    await showMap();
    click('Fler ägg');
    expect(screen.getByRole('button', { name: 'Ägg 31, Ej kontrollerat' })).toBeVisible();
    fireEvent.change(screen.getByLabelText('Filtrera ägg'), { target: { value: 'uncertain' } });
    expect(screen.getByRole('button', { name: 'Ägg 5, Osäkert' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Fler ägg' })).not.toBeInTheDocument();
  });

  it('behåller anteckningen när skrivningen misslyckas', async () => {
    api.insert.mockResolvedValueOnce({ error: { code: '42501' } });
    setup();
    await showMap();
    click('Ägg 5, Osäkert');
    fireEvent.change(screen.getByLabelText('Anteckning'), { target: { value: 'Avvakta' } });
    click('Spara');
    expect(await screen.findByRole('alert')).toHaveTextContent('Kunde inte spara');
    expect(screen.getByLabelText('Anteckning')).toHaveValue('Avvakta');
    click('Spara');
    await screen.findByText('Ägg 5 sparat.');
  });

  it('visar inga foton från andra kullar och godkänner bara tillåtna bildformat', async () => {
    const name = crypto.randomUUID() + '.jpg';
    await expect(getPhoto(batch, 'annan/kull/' + name)).rejects.toThrow();
    await expect(getPhoto(batch, 'owner/annan/' + name)).rejects.toThrow();
    await expect(getPhoto(batch, 'owner/kull/../' + name)).rejects.toThrow();
    expect(api.download).not.toHaveBeenCalled();
    expect(validPhoto(new File(['svg'], 'x.jpg', { type: 'image/svg+xml' }))).toBe(false);
    expect(validPhoto(new File([], 'x.jpg', { type: 'image/jpeg' }))).toBe(false);
    expect(validPhoto(new File(['jpg'], 'x.jpg', { type: 'image/jpeg' }))).toBe(true);
  });

  it('laddar upp omkodad JPG privat och städar bort fotot om journalposten nekas', async () => {
    const { recordEgg } = await import('./journal');
    const encoded = new Blob(['jpeg'], { type: 'image/jpeg' });
    vi.stubGlobal('URL', { createObjectURL: vi.fn(() => 'blob:example'), revokeObjectURL: vi.fn() });
    vi.stubGlobal(
      'Image',
      class {
        naturalWidth = 100;
        naturalHeight = 100;
        decode = vi.fn().mockResolvedValue(undefined);
      }
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
      fillRect: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => callback(encoded));
    api.insert.mockResolvedValueOnce({ error: { code: '42501' } });
    api.upload.mockResolvedValueOnce({ error: null });
    api.remove.mockResolvedValueOnce({ error: null });
    await expect(
      recordEgg(
        'owner',
        { hatch_id: batch.id, egg_no: 5, note: null, status: 'observed', observed_on: '2026-03-30' },
        new File(['png'], 'plats.png', { type: 'image/png' })
      )
    ).rejects.toThrow('Kunde inte spara');
    const path = api.upload.mock.calls[0][0];
    expect(path).toMatch(/^owner\/kull\/[a-f0-9-]{36}\.jpg$/);
    expect(api.upload.mock.calls[0][1]).toBe(encoded);
    expect(api.remove).toHaveBeenCalledWith([path]);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:example');
  });
});

describe('Markera flera ägg', () => {
  const pick = (name: string) => fireEvent.click(screen.getByRole('radio', { name }));

  it('sparar olika statusar för hela kullen i ett anrop', async () => {
    api.observations = [egg, { ...egg, id: 'gone', egg_no: 7, status: 'removed' }];
    setup();
    await showMap();
    click('Markera flera ägg');
    expect(screen.getByRole('radio', { name: 'Utvecklas' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Spara 0 ägg' })).toBeDisabled();
    pick('Ser klart ut');
    click('Ägg 2, Ej kontrollerat');
    click('Ägg 3, Ej kontrollerat');
    click('Ägg 3, Ser klart ut');
    expect(screen.getByRole('button', { name: 'Ägg 2, Ser klart ut' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    pick('Utvecklas');
    // Ägg 7 är borttaget och följer inte med.
    screen.getByRole('button', { name: 'Markera övriga (5)' }).focus();
    click('Markera övriga (5)');
    const none = screen.getByRole('button', { name: 'Markera övriga (0)' });
    expect(none).toHaveFocus();
    expect(none).toHaveAttribute('aria-disabled', 'true');
    expect(none).toBeEnabled();
    fireEvent.click(none);
    fireEvent.change(screen.getByLabelText('Datum'), { target: { value: '2026-03-29' } });
    expect(api.upsert).not.toHaveBeenCalled();
    click('Spara 6 ägg');
    expect(await screen.findByText('6 ägg sparade.')).toBeVisible();
    expect(api.upsert).toHaveBeenCalledTimes(1);
    const [rows, options] = api.upsert.mock.calls[0];
    expect(options).toEqual({ onConflict: 'id', ignoreDuplicates: true });
    expect(rows.map((row: Observation) => [row.egg_no, row.status])).toEqual([
      [2, 'clear'],
      [1, 'developing'],
      [3, 'developing'],
      [4, 'developing'],
      [5, 'developing'],
      [6, 'developing'],
    ]);
    expect(
      rows.every((row: Observation) => row.hatch_id === 'kull' && row.observed_on === '2026-03-29')
    ).toBe(true);
    expect(screen.getByRole('button', { name: 'Ägg 1, Utvecklas' })).toHaveAttribute(
      'aria-haspopup',
      'dialog'
    );
    expect(screen.getByRole('button', { name: 'Markera flera ägg' })).toHaveFocus();
  });

  it('behåller markeringen när svaret uteblir och sparar inget dubbelt vid nytt försök', async () => {
    api.upsert.mockImplementationOnce((rows: Observation[]) => {
      api.observations.unshift(...rows);
      return { error: { message: 'Failed to fetch' } };
    });
    setup();
    await showMap();
    click('Markera flera ägg');
    click('Ägg 1, Ej kontrollerat');
    click('Spara 1 ägg');
    expect(await screen.findByRole('alert')).toHaveTextContent('Kunde inte spara');
    click('Spara 1 ägg');
    expect(await screen.findByText('1 ägg sparat.')).toBeVisible();
    expect(api.upsert.mock.calls[1][0]).toEqual(api.upsert.mock.calls[0][0]);
    expect(api.observations.filter((row) => row.egg_no === 1)).toHaveLength(1);
  });

  it('tar med ägg som lämnat maskinen först när de filtrerats fram, och sparar inget vid avbrott', async () => {
    api.observations = [egg, { ...egg, id: 'gone', egg_no: 7, status: 'removed' }];
    setup();
    await showMap();
    fireEvent.change(screen.getByLabelText('Filtrera ägg'), { target: { value: 'removed' } });
    click('Markera flera ägg');
    click('Markera övriga (1)');
    expect(screen.getByRole('button', { name: 'Ägg 7, Utvecklas' })).toBeVisible();
    click('Avbryt');
    expect(screen.getByRole('button', { name: 'Ägg 7, Borttaget' })).toBeVisible();
    expect(api.upsert).not.toHaveBeenCalled();
  });
});

describe('Ta bort foto', () => {
  // Avmontera medan URL fortfarande är utbytt.
  afterEach(cleanup);
  const path = 'owner/kull/' + '0'.repeat(8) + '-0000-4000-8000-000000000001.jpg';
  const open = async (row = batch, viewer = false) => {
    vi.stubGlobal('URL', { createObjectURL: vi.fn(() => 'blob:example'), revokeObjectURL: vi.fn() });
    api.observations = [{ ...egg, photo_path: path }];
    api.download.mockResolvedValue({ data: new Blob(['jpeg']), error: null });
    api.remove.mockResolvedValue({ data: [{}], error: null });
    setup(row, viewer);
    await showMap();
    click('Ägg 5, Osäkert');
    await screen.findByAltText('Ägg 5, 2026-03-13');
  };
  const detach = (stored: () => boolean) =>
    api.rpc.mockImplementation(async () => {
      api.observations = [egg];
      return { data: stored() ? path : null, error: null };
    });

  it('frågar först, raderar filen även i en avslutad kull och behåller anteckningen', async () => {
    let stored = true;
    detach(() => stored);
    await open(hatched);
    api.remove.mockImplementation(async () => {
      stored = false;
      return { data: [{}], error: null };
    });
    click('Ta bort fotot från 2026-03-13');
    click('Behåll');
    expect(api.rpc).not.toHaveBeenCalled();
    click('Ta bort fotot från 2026-03-13');
    click('Ta bort');
    await waitFor(() => expect(screen.queryByAltText('Ägg 5, 2026-03-13')).not.toBeInTheDocument());
    expect(api.rpc).toHaveBeenCalledWith('remove_hatch_photo', { p_observation: 'first' });
    expect(api.remove).toHaveBeenCalledWith([path]);
    expect(screen.getByText('Svårt att se')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Ta bort' })).not.toBeInTheDocument();
  });

  it('säger till och låter dig försöka igen när filen ligger kvar', async () => {
    let stored = true;
    detach(() => stored);
    await open();
    click('Ta bort fotot från 2026-03-13');
    click('Ta bort');
    expect(await screen.findByRole('alert')).toHaveTextContent('Filen kunde inte raderas');
    stored = false;
    click('Ta bort');
    await waitFor(() => expect(screen.queryByAltText('Ägg 5, 2026-03-13')).not.toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('visar databasens besked när någon annan har lagt till fotot', async () => {
    api.rpc.mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'Bara gårdens ägare eller den som lade till fotot kan ta bort det.' },
    });
    await open();
    click('Ta bort fotot från 2026-03-13');
    click('Ta bort');
    expect(await screen.findByRole('alert')).toHaveTextContent('Bara gårdens ägare');
    expect(api.remove).not.toHaveBeenCalled();
    expect(screen.getByAltText('Ägg 5, 2026-03-13')).toBeVisible();
  });

  it('erbjuds inte läsare', async () => {
    await open(batch, true);
    expect(screen.queryByRole('button', { name: /Ta bort fotot/ })).not.toBeInTheDocument();
  });
});

describe('Kycklingbox', () => {
  it('räknar hela kalenderveckor vid sommartid, utan framtida veckor', () => {
    expect(currentWeek('2026-03-23', '2026-03-22')).toBe(0);
    expect(currentWeek('2026-03-23', '2026-03-29')).toBe(1);
    expect(currentWeek('2026-03-23', '2026-03-30')).toBe(2);
    expect(currentWeek('ogiltigt', '2026-03-30')).toBe(0);
  });

  it('visar ingen box utan kläckta ungar', () => {
    setup({ ...hatched, hatched_count: 0 });
    expect(screen.queryByRole('button', { name: /Kycklingbox/ })).not.toBeInTheDocument();
  });

  it('för över senaste antal, begränsar till antalet kläckta och uppdaterar samma vecka', async () => {
    api.weeks = [{ ...savedWeek, week_no: 1 }];
    setup(hatched);
    click(/Kycklingbox/);
    const count = await screen.findByLabelText('Antal kycklingar');
    expect(count).toHaveValue(3);
    expect(count).toHaveAttribute('max', '4');
    expect(screen.getAllByRole('option')).toHaveLength(2);
    fireEvent.change(count, { target: { value: '5' } });
    click('Spara vecka 2');
    expect(api.createWeek).not.toHaveBeenCalled();
    fireEvent.change(count, { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Uppmätt temperatur (°C)'), { target: { value: '28.5' } });
    click('Spara vecka 2');
    await waitFor(() =>
      expect(api.createWeek).toHaveBeenCalledWith({
        hatch_id: 'kull',
        week_no: 2,
        chick_count: 3,
        temperature_c: 28.5,
        note: null,
      })
    );
    expect(await screen.findByText(/28,5 °C/)).toBeVisible();
    click('Uppdatera vecka 2');
    await waitFor(() => expect(api.updateWeek).toHaveBeenCalledTimes(1));
    expect(api.weeks).toHaveLength(2);
  });

  it.each(['ny', 'befintlig'])('skyddar en %s vecka när en annan redigerare sparar först', async (kind) => {
    api.weeks = kind === 'ny' ? [] : [savedWeek];
    setup(hatched);
    click(/Kycklingbox/);
    const note = await screen.findByLabelText('Beteende och utveckling');
    fireEvent.change(note, { target: { value: 'Mitt eget utkast' } });
    api.weeks = [newerWeek];
    click(kind === 'ny' ? 'Spara vecka 2' : 'Uppdatera vecka 2');
    const conflict = await screen.findByRole('alert');
    expect(conflict).toHaveTextContent('Flyttade två');
    expect(conflict).toHaveTextContent('26,5 °C');
    expect(note).toHaveValue('Mitt eget utkast');
    expect(api.weeks).toEqual([newerWeek]);
    expect(screen.getByRole('button', { name: /vecka 2$/ })).toBeDisabled();
    click('Behåll mitt utkast');
    expect(api.weeks).toEqual([newerWeek]);
    expect(note).toHaveValue('Mitt eget utkast');
    click('Uppdatera vecka 2');
    expect(await screen.findByText('Vecka 2 sparad.')).toBeVisible();
    expect(api.weeks[0].note).toBe('Mitt eget utkast');
    expect(api.weeks).toHaveLength(1);
  });

  it('byter inte ut ett utkast vid bakgrundshämtning innan användaren valt den sparade veckan', async () => {
    api.weeks = [savedWeek];
    const client = setup(hatched);
    click(/Kycklingbox/);
    const note = await screen.findByLabelText('Beteende och utveckling');
    fireEvent.change(note, { target: { value: 'Mitt utkast' } });
    api.weeks = [newerWeek];
    await client.invalidateQueries({ queryKey: ['hatch-weeks', batch.id] });
    expect(await screen.findByRole('alert')).toHaveTextContent('Vecka 2 har ändrats');
    expect(note).toHaveValue('Mitt utkast');
    click('Använd sparad vecka');
    expect(note).toHaveValue('Flyttade två');
    expect(screen.getByLabelText('Uppmätt temperatur (°C)')).toHaveValue(26.5);
    expect(screen.getByLabelText('Antal kycklingar')).toHaveValue(2);
    expect(api.updateWeek).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('visar veckor utan skrivmöjligheter för läsare', async () => {
    api.weeks = [savedWeek];
    setup(hatched, true);
    click(/Kycklingbox/);
    expect(await screen.findByText('Pigga')).toBeVisible();
    expect(screen.queryByLabelText('Antal kycklingar')).toBeNull();
    expect(api.updateWeek).not.toHaveBeenCalled();
    expect(api.createWeek).not.toHaveBeenCalled();
  });

  it('bevarar utkast och visar behörighetsfel när en redigerare mist rättigheten', async () => {
    api.weeks = [savedWeek];
    api.updateWeek.mockImplementationOnce((row) => ({
      ...weekWrite(row, false),
      single: () => ({ error: { code: '42501' } }),
    }));
    setup(hatched);
    click(/Kycklingbox/);
    const note = await screen.findByLabelText('Beteende och utveckling');
    fireEvent.change(note, { target: { value: 'Utkast' } });
    click('Uppdatera vecka 2');
    expect(await screen.findByRole('alert')).toHaveTextContent('saknar behörighet');
    expect(note).toHaveValue('Utkast');
    expect(api.weeks).toEqual([savedWeek]);
  });
});
