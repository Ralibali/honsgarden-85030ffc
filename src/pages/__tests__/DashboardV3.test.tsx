import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DashboardV3 from '@/pages/DashboardV3';
import { todayLocal } from '@/lib/datetime';

const state = vi.hoisted(() => ({
  queries: new Map<string, {
    data: unknown;
    isPending: boolean;
    isLoading: boolean;
    isError: boolean;
    isSuccess: boolean;
    refetch: ReturnType<typeof vi.fn>;
  }>(),
  eggProps: vi.fn(),
  invalidate: vi.fn(),
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => state.queries.get(String(queryKey[0])),
  useQueryClient: () => ({ invalidateQueries: state.invalidate }),
}));
vi.mock('@/lib/api', () => ({ api: {
  getEggs: vi.fn(), getHens: vi.fn(), getDailyChores: vi.fn(), getFeedRecords: vi.fn(),
  getHatchings: vi.fn(), getCoopSettings: vi.fn(),
} }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'owner', name: 'Karin' } }) }));
vi.mock('@/hooks/usePageTitle', () => ({ usePageTitle: vi.fn() }));
vi.mock('@/hooks/useFeedWeighing', () => ({ useFeedWeighing: () => ({ data: undefined }) }));
vi.mock('@/lib/seasonalMode', () => ({ getSeasonalMode: () => 'spring', trackSeasonalModeIfChanged: vi.fn() }));
vi.mock('@/lib/reminderSchedule', () => ({
  REMINDERS_QUERY_KEY: ['reminders'], fetchReminders: vi.fn(),
  isOpenReminder: (status: string) => status === 'pending',
}));
vi.mock('@/components/dashboard/QuickEggLogCard', () => ({
  default: (props: { todayEggs: number; hens: { id: string; name: string }[] }) => {
    state.eggProps(props);
    return (
      <section data-testid="available-egg-log" aria-label="Dagens ägg">
        <p>{props.todayEggs} ägg idag</p>
        <button type="button">Logga ägg</button>
        {props.hens.map(hen => <span key={hen.id}>{hen.name}</span>)}
      </section>
    );
  },
}));
vi.mock('@/components/dashboard/TodayChoresInline', () => ({
  default: ({ chores }: { chores: { id: string; title: string; completed: boolean }[] }) => (
    <div>{chores.map(chore => (
      <label key={chore.id}><input type="checkbox" defaultChecked={chore.completed} />{chore.title}</label>
    ))}</div>
  ),
}));
vi.mock('@/components/diary/DiaryCard', () => ({
  default: () => <section data-testid="available-diary"><a href="/app/dagbok?write=1">Skriv i dagboken</a></section>,
}));
vi.mock('@/components/dashboard/OnboardingChecklistCard', () => ({ default: () => <div data-testid="onboarding" /> }));
vi.mock('@/components/dashboard/HenRaceCard', () => ({ default: () => <div data-testid="hen-ranking" /> }));
vi.mock('@/components/dashboard/FarmPulseCard', () => ({ default: () => <div data-testid="farm-pulse" /> }));
vi.mock('@/components/dashboard/WeekRingCard', () => ({ default: () => <div data-testid="week-progress" /> }));
vi.mock('@/components/dashboard/WeekInsightLine', () => ({ default: () => <div data-testid="week-insights" /> }));
vi.mock('@/components/dashboard/MonthRecapCard', () => ({ default: () => <div data-testid="month-recap" /> }));
vi.mock('@/components/dashboard/MonthRecapShare', () => ({ default: () => <div data-testid="month-share" /> }));
vi.mock('@/components/dashboard/CoopDoor', () => ({ default: () => null }));
vi.mock('@/components/TrialExpiryBanner', () => ({ default: () => null }));

function setQuery(key: string, patch: Partial<NonNullable<ReturnType<typeof state.queries.get>>>) {
  const previous = state.queries.get(key);
  state.queries.set(key, {
    data: [], isPending: false, isLoading: false, isError: false, isSuccess: true,
    refetch: vi.fn(), ...previous, ...patch,
  });
}

function view() {
  return <MemoryRouter><DashboardV3 /></MemoryRouter>;
}

beforeEach(() => {
  vi.clearAllMocks();
  state.queries.clear();
  for (const key of ['eggs', 'hens', 'daily-chores', 'feed-records', 'hatchings', 'reminders', 'coop-settings', 'dashboard-local-weather']) {
    setQuery(key, {});
  }
  setQuery('eggs', { data: [{
    id: 'egg-today', count: 3, date: todayLocal(), created_at: new Date().toISOString(),
    user_id: 'owner', hen_id: 'hen-blue', shell_colors: { blue: 3 },
  }] });
  setQuery('hens', { data: [{ id: 'hen-blue', name: 'Blanka', is_active: true, hen_type: 'hen' }] });
  setQuery('daily-chores', { data: [{ id: 'water', title: 'Byt vatten', completed: false }] });
  setQuery('coop-settings', { data: undefined, isSuccess: false });
  setQuery('dashboard-local-weather', { data: undefined, isSuccess: false });
});

afterEach(cleanup);

describe('independent dashboard data states', () => {
  it('keeps logging and the diary usable when only the chores fail', () => {
    setQuery('daily-chores', { data: undefined, isError: true, isSuccess: false });
    render(view());

    expect(screen.getByText('3 ägg idag')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Logga ägg' })).toBeEnabled();
    expect(within(screen.getByTestId('available-diary')).getByRole('link', { name: 'Skriv i dagboken' })).toBeInTheDocument();
    expect(screen.queryByText('Du har inga sysslor inlagda ännu.')).not.toBeInTheDocument();
    const chores = screen.getByRole('region', { name: 'Dagens sysslor' });
    expect(within(chores).getByText('Kunde inte läsa dagens sysslor')).toBeInTheDocument();
    fireEvent.click(within(chores).getByRole('button', { name: 'Försök igen' }));
    expect(state.queries.get('daily-chores')!.refetch).toHaveBeenCalledTimes(1);
    expect(state.queries.get('eggs')!.refetch).not.toHaveBeenCalled();
    expect(state.queries.get('hens')!.refetch).not.toHaveBeenCalled();
  });

  it('allows generic egg logging without claiming an empty flock when hens are unavailable', () => {
    setQuery('hens', { data: undefined, isPending: true, isLoading: true, isSuccess: false });
    const rendered = render(view());
    expect(screen.getByText('Hämtar flocken…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Logga ägg' })).toBeEnabled();
    expect(screen.getByRole('link', { name: 'Min flock' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: '0 hönor' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('hen-ranking')).not.toBeInTheDocument();
    expect(screen.queryByTestId('onboarding')).not.toBeInTheDocument();
    expect(state.eggProps).toHaveBeenLastCalledWith(expect.objectContaining({
      todayEggs: 3, hens: [], allowZeroDay: false,
    }));

    setQuery('hens', { isPending: false, isLoading: false, isError: true });
    rendered.rerender(view());
    expect(screen.getByText('Kunde inte läsa flocken')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Byt vatten' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Försök igen' }));
    expect(state.queries.get('hens')!.refetch).toHaveBeenCalledTimes(1);
    expect(state.queries.get('eggs')!.refetch).not.toHaveBeenCalled();
  });

  it('keeps chores and diary available without fabricated egg totals while the egg log is unknown', () => {
    setQuery('eggs', { data: undefined, isPending: true, isLoading: true, isSuccess: false });
    const rendered = render(view());
    expect(screen.getByText('Hämtar äggloggen…')).toBeInTheDocument();
    expect(screen.queryByTestId('available-egg-log')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Ägg dag för dag')).not.toBeInTheDocument();
    expect(screen.queryByTestId('week-progress')).not.toBeInTheDocument();
    expect(screen.queryByTestId('week-insights')).not.toBeInTheDocument();
    expect(screen.queryByTestId('month-pace')).not.toBeInTheDocument();
    expect(screen.queryByTestId('hen-ranking')).not.toBeInTheDocument();
    expect(screen.queryByTestId('onboarding')).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Byt vatten' })).toBeInTheDocument();
    expect(screen.getByTestId('available-diary')).toBeInTheDocument();

    setQuery('eggs', { isPending: false, isLoading: false, isError: true });
    rendered.rerender(view());
    expect(screen.getByText('Kunde inte läsa äggloggen')).toBeInTheDocument();
    expect(screen.queryByTestId('available-egg-log')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Försök igen' }));
    expect(state.queries.get('eggs')!.refetch).toHaveBeenCalledTimes(1);
    expect(state.queries.get('daily-chores')!.refetch).not.toHaveBeenCalled();
  });

  it('retains cached eggs, hens and chores after failed refreshes and retries each source separately', () => {
    for (const key of ['eggs', 'hens', 'daily-chores']) setQuery(key, { isError: true, isSuccess: false });
    render(view());
    expect(screen.getByText('3 ägg idag')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Logga ägg' })).toBeEnabled();
    expect(within(screen.getByTestId('available-egg-log')).getByText('Blanka')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Byt vatten' })).toBeInTheDocument();
    expect(screen.getByLabelText('Ägg dag för dag')).toBeInTheDocument();
    expect(screen.getByTestId('hen-ranking')).toBeInTheDocument();

    for (const [key, title] of [
      ['eggs', 'Visar senast hämtade ägg. Uppdateringen misslyckades.'],
      ['hens', 'Visar senast hämtade flock. Uppdateringen misslyckades.'],
      ['daily-chores', 'Visar senast hämtade sysslor. Uppdateringen misslyckades.'],
    ]) {
      const notice = screen.getByText(title).closest('[role="status"]') as HTMLElement;
      fireEvent.click(within(notice).getByRole('button', { name: 'Försök igen' }));
      expect(state.queries.get(key)!.refetch).toHaveBeenCalledTimes(1);
    }
  });
});
