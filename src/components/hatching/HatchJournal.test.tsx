import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import HatchJournal from './HatchJournal';
import { currentWeek, getPhoto, validPhoto, type Observation, type Batch, type Week } from './journal';

const api = vi.hoisted(() => ({
  observations: [] as Observation[],
  weeks: [] as Week[],
  insert: vi.fn(),
  upsert: vi.fn(),
  read: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
  download: vi.fn(),
}));
vi.mock('@/lib/datetime', () => ({ todayInTz: () => '2026-03-30' }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => ({
      insert: api.insert,
      upsert: api.upsert,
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
}

beforeEach(() => {
  vi.clearAllMocks();
  api.observations = [egg];
  api.weeks = [];
  api.insert.mockImplementation((row) => {
    api.observations.unshift({ ...row, created_at: '2026-03-30T12:00:00Z' });
    return { error: null };
  });
  api.upsert.mockImplementation((row) => {
    api.weeks = [row, ...api.weeks.filter((w) => w.week_no !== row.week_no)];
    return { error: null };
  });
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
    api.weeks = [{ hatch_id: 'kull', week_no: 1, chick_count: 3, temperature_c: 29, note: 'Pigga' }];
    setup(hatched);
    click(/Kycklingbox/);
    const count = await screen.findByLabelText('Antal kycklingar');
    expect(count).toHaveValue(3);
    expect(count).toHaveAttribute('max', '4');
    expect(screen.getAllByRole('option')).toHaveLength(2);
    fireEvent.change(count, { target: { value: '5' } });
    click('Spara vecka 2');
    expect(api.upsert).not.toHaveBeenCalled();
    fireEvent.change(count, { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Uppmätt temperatur (°C)'), { target: { value: '28.5' } });
    click('Spara vecka 2');
    await waitFor(() =>
      expect(api.upsert).toHaveBeenCalledWith(
        { hatch_id: 'kull', week_no: 2, chick_count: 3, temperature_c: 28.5, note: null },
        { onConflict: 'hatch_id,week_no' }
      )
    );
    expect(await screen.findByText(/28,5 °C/)).toBeVisible();
    click('Uppdatera vecka 2');
    await waitFor(() => expect(api.upsert).toHaveBeenCalledTimes(2));
    expect(api.weeks).toHaveLength(2);
  });
});
