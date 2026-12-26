import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { eligibleForMove, stageLabel, validWeighing, weightSeries } from './birds';
import MoveBirds from './MoveBirds';
import WeightHistory from './WeightHistory';
import HenPhotoTimeline from '@/components/hen/HenPhotoTimeline';

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), weights: vi.fn(), photos: vi.fn() }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'alice' } }) }));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: mocks.rpc,
    from: (table: string) => {
      const row = { select: vi.fn(), eq: vi.fn(), order: vi.fn(), range: mocks.weights };
      row.select.mockReturnValue(row);
      row.eq.mockReturnValue(row);
      row.order.mockReturnValue(row);
      if (table === 'hen_photos') row.order.mockReturnValueOnce(row).mockImplementation(mocks.photos);
      return row;
    },
  },
}));

const bird = { id: 'bird1', name: 'Siri', user_id: 'alice', flock_id: null, is_active: true, birth_date: null, death_date: null };
const second = { ...bird, id: 'bird2', name: 'Kajsa' };
const target = { id: 'north', name: 'Norr', user_id: 'alice' };
function mount(content: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter>{content}</MemoryRouter></QueryClientProvider>);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.rpc.mockResolvedValue({ data: 2, error: null });
  mocks.weights.mockResolvedValue({ data: [{ weighed_on: '2026-03-02', grams: 140 }], error: null });
  mocks.photos.mockResolvedValue({ data: [], error: null });
});

it('uses actual elapsed days on the curve and rejects invalid weights or calendar dates', () => {
  const points = weightSeries([
    { weighed_on: '2026-04-04', grams: 500 }, { weighed_on: '2026-03-27', grams: 200 }, { weighed_on: '2026-03-29', grams: 250 },
  ]);
  expect(points.map(point => point.x)).toEqual([8, 79, 292]);
  expect(points.map(point => point.grams)).toEqual([200, 250, 500]);
  expect(validWeighing('25', '2026-02-28', '2026-02-28')).toBe(true);
  for (const weight of ['', '0', '-1', '1e3', '4.1', '100001']) {
    expect(validWeighing(weight, '2026-03-01', '2026-03-01')).toBe(false);
  }
  expect(validWeighing('25', '2026-02-30', '2026-03-31')).toBe(false);
  expect(validWeighing('25', '2026-03-02', '2026-03-01')).toBe(false);
  expect(validWeighing('25', '2026-03-02', '2026-03-05', '2026-03-03')).toBe(false);
});

it('displays chick and laying stages for chickens and other species', () => {
  expect(stageLabel('hen', 'chicken')).toBe('Höna');
  expect(stageLabel('chick', 'duck')).toBe('Unge');
  expect(stageLabel('rooster', 'goose')).toBe('Hane');
});

it('updates an existing weighing only with explicit replacement and the previous value', async () => {
  mount(<WeightHistory bird={bird} />);
  fireEvent.change(await screen.findByLabelText('Vägdatum'), { target: { value: '2026-03-02' } });
  fireEvent.change(screen.getByLabelText('Vikt i gram'), { target: { value: '150' } });
  fireEvent.click(screen.getByRole('button', { name: 'Ersätt 140 g' }));
  await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith('save_hen_weight', {
    p_hen: 'bird1', p_day: '2026-03-02', p_grams: 150, p_previous: 140,
  }));
});

it('shows weights without write controls for viewers', async () => {
  mocks.rpc.mockResolvedValue({ data: false, error: null });
  mount(<WeightHistory bird={{ ...bird, user_id: 'bob' }} />);
  expect(await screen.findByText('140 g', { selector: 'p' })).toBeVisible();
  expect(screen.queryByLabelText('Vikt i gram')).not.toBeInTheDocument();
});

it('shows a real error instead of empty data if loading weights fails', async () => {
  mocks.weights.mockResolvedValue({ data: null, error: new Error('offline') });
  mount(<WeightHistory bird={bird} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Kunde inte läsa vägningarna');
  expect(screen.queryByText('Inga vägningar ännu.')).not.toBeInTheDocument();
});

it('filters inactive, foreign and already assigned birds, then moves after review only', async () => {
  const birds = [bird, second, { ...bird, id: 'inactive', is_active: false },
    { ...bird, id: 'foreign', user_id: 'bob' }, { ...bird, id: 'already', flock_id: 'north' }];
  expect(eligibleForMove(birds, target)).toEqual([bird, second]);
  mount(<MoveBirds birds={birds} flocks={[target]} />);
  fireEvent.click(screen.getByRole('button', { name: 'Flytta flera' }));
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'north' } });
  fireEvent.click(await screen.findByRole('checkbox', { name: /Siri/ }));
  fireEvent.click(screen.getByRole('checkbox', { name: /Kajsa/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Granska urval (2)' }));
  expect(mocks.rpc).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Flytta nu' }));
  await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith('move_flock_birds', { p_target: 'north', p_birds: ['bird1', 'bird2'] }));
});

it('preserves the album for viewers without upload actions', async () => {
  mount(<HenPhotoTimeline readOnly henId="bird1" henName="Siri" />);
  expect(await screen.findByText('Inga bilder ännu.')).toBeVisible();
  expect(screen.queryByRole('button', { name: /Lägg till/ })).not.toBeInTheDocument();
});
