import { StrictMode, useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CalculationFollowUp, EggCalculationPanel } from '@/components/eggs/EggCalculationPanel';
import type { ButtonProps } from '@/components/ui/button';
import EggCalculator from '@/pages/EggCalculator';
import { loginDestination } from '@/lib/authDestination';
import { CALCULATION_DESTINATION, DRAFT_KEY, storeCalculation } from '@/lib/eggCalculation';
import type { EggLog, Flock } from '@/lib/api';

const api = vi.hoisted(() => ({ readCalculation: vi.fn(), saveCalculation: vi.fn(), deleteCalculation: vi.fn() }));
const track = vi.hoisted(() => vi.fn());
const activation = vi.hoisted(() => ({ repeatBeforeRender: false }));
vi.mock('@/components/ui/button', async importOriginal => {
  const { Button, ...otherExports } = await importOriginal<typeof import('@/components/ui/button')>();
  return {
    ...otherExports,
    Button: ({ onClick, ...props }: ButtonProps) => <Button {...props} onClick={event => {
      const repeat = activation.repeatBeforeRender;
      activation.repeatBeforeRender = false;
      onClick?.(event);
      if (repeat) onClick?.(event);
    }} />,
  };
});
vi.mock('@/lib/analytics', () => ({ trackEvent: track }));
vi.mock('@/lib/eggCalculationApi', () => api);
vi.mock('@/hooks/useAuth', () => ({ usePublicAuth: () => ({ user: null, loading: false }) }));
vi.mock('@/hooks/useSeo', () => ({ useSeo: () => {} }));
vi.mock('@/components/LandingNavbar', () => ({ default: () => null }));
vi.mock('@/components/NewsletterSignup', () => ({ default: () => null }));

const inputs = { hen_count: 9, eggs_per_hen_week: 5, feed_cost_month: 300, other_cost_month: 100, egg_price: 5 };
const saved = { ...inputs, draft_id: 'testdraft', user_id: 'me', started_on: '2026-12-19', flock_id: null };
const common = { accountId: 'me', eggs: [] as EggLog[], today: '2026-12-19' };
const openComposer = vi.fn();

function LoginTarget() {
  const { search } = useLocation();
  const nav = useNavigate();
  return <button onClick={() => nav(loginDestination(new URLSearchParams(search)))}>{search}</button>;
}

function mount(path = CALCULATION_DESTINATION, reviewDay = '2026-12-26') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const flocks = [{ id: 'flock-1', user_id: 'me', name: 'Ängen' }, { id: 'flock-2', user_id: 'other', name: 'Annan' }] as Flock[];
  return render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/verktyg/aggkalkylator" element={<EggCalculator />} />
      <Route path="/login" element={<LoginTarget />} />
      <Route path="/app/eggs" element={<EggCalculationPanel {...common} flocks={flocks} flocksReady openComposer={openComposer} />} />
      <Route path="/app" element={<CalculationFollowUp {...common} today={reviewDay} />} />
    </Routes>
  </MemoryRouter></QueryClientProvider>);
}

beforeEach(() => {
  vi.clearAllMocks();
  api.readCalculation.mockResolvedValue(null);
});
afterEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

it('carries edited values through the actual login return URL without leaking them and requires confirmation', async () => {
  api.saveCalculation.mockResolvedValue({ ...saved, flock_id: 'flock-1' });
  mount('/verktyg/aggkalkylator');
  expect(track).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Antal höns'), { target: { value: '-1' } });
  expect(screen.getByText('Spara till min flock')).toBeDisabled();
  expect(track).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Antal höns'), { target: { value: '8' } });
  fireEvent.change(screen.getByLabelText('Antal höns'), { target: { value: '9' } });
  expect(track).toHaveBeenCalledTimes(1);
  expect(track).toHaveBeenCalledWith('Public Tool Used', { tool: 'aggkalkylator' });
  fireEvent.click(screen.getByText('Spara till min flock'));
  const login = screen.getByRole('button');
  expect(login.textContent).toBe('?mode=register&source=tool&returnTo=%2Fapp%2Feggs%3Fkalkyl%3D1');
  fireEvent.click(login);
  const confirm = await screen.findByText('Bekräfta och spara');
  expect(screen.getByText('9 hönor · 45 ägg per vecka')).toBeInTheDocument();
  expect(screen.queryByText('Annan')).toBeNull();
  expect(api.saveCalculation).not.toHaveBeenCalled();
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'flock-1' } });
  fireEvent.click(confirm);
  await screen.findByText('Visa sparad kalkyl');
  expect(api.saveCalculation).toHaveBeenCalledWith('me', expect.objectContaining(inputs), null, 'flock-1');
  expect(sessionStorage.getItem(DRAFT_KEY)).toBeNull();
  fireEvent.click(screen.getByText('Logga dagens plock'));
  expect(openComposer).toHaveBeenCalledWith('2026-12-19', 'flock-1');
});

it('preserves the draft when the account table is unavailable and allows retry or cancellation', async () => {
  storeCalculation(inputs, 'me');
  api.readCalculation.mockRejectedValueOnce(new Error('missing migration'));
  mount();
  await screen.findByText('Försök igen');
  expect(screen.queryByText('Bekräfta och spara')).toBeNull();
  expect(sessionStorage.getItem(DRAFT_KEY)).toBeTruthy();
  fireEvent.click(screen.getByText('Försök igen'));
  await screen.findByText('Bekräfta och spara');
  fireEvent.click(screen.getByText('Avbryt'));
  expect(sessionStorage.getItem(DRAFT_KEY)).toBeNull();
  expect(api.saveCalculation).not.toHaveBeenCalled();
});

it('keeps a failed save recoverable without silently replacing a calculation', async () => {
  storeCalculation(inputs, 'me');
  api.readCalculation.mockResolvedValue(saved);
  api.saveCalculation.mockRejectedValueOnce(new Error('changed elsewhere'));
  mount();
  fireEvent.click(await screen.findByText('Ersätt kalkylen'));
  await screen.findByRole('alert');
  expect(api.saveCalculation).toHaveBeenCalledWith('me', expect.objectContaining(inputs), 'testdraft', 'all');
  expect(sessionStorage.getItem(DRAFT_KEY)).toBeTruthy();
});

it('gör ett sparanrop vid två samtidiga bekräftelser och tillåter ett nytt försök efter fel', async () => {
  storeCalculation(inputs, 'me');
  let rejectSave!: (error: Error) => void;
  api.saveCalculation.mockImplementationOnce(() => new Promise((_resolve, reject) => {
    rejectSave = reject;
  })).mockResolvedValue(saved);
  mount();
  const confirm = await screen.findByRole('button', { name: 'Bekräfta och spara' });

  // Anropa samma renderade callback två gånger innan React kan byta ut den.
  activation.repeatBeforeRender = true;
  await act(async () => {
    confirm.click();
    await vi.dynamicImportSettled();
  });

  expect(api.saveCalculation).toHaveBeenCalledTimes(1);
  expect(api.saveCalculation).toHaveBeenCalledWith('me', expect.objectContaining(inputs), null, 'all');
  expect(screen.getByRole('button', { name: 'Sparar…' })).toBeDisabled();

  await act(async () => rejectSave(new Error('save unavailable')));
  await screen.findByRole('alert');
  expect(sessionStorage.getItem(DRAFT_KEY)).toBeTruthy();
  fireEvent.click(await screen.findByRole('button', { name: 'Bekräfta och spara' }));

  await screen.findByText('Visa sparad kalkyl');
  expect(api.saveCalculation).toHaveBeenCalledTimes(2);
  expect(sessionStorage.getItem(DRAFT_KEY)).toBeNull();
  expect(openComposer).not.toHaveBeenCalled();
});

it('erbjuder inte sparning av ett utkast som tillhör det föregående kontot', async () => {
  storeCalculation(inputs, 'other');
  mount();

  expect(await screen.findByRole('status')).toHaveTextContent('Inget aktuellt utkast');
  expect(screen.queryByRole('button', { name: 'Bekräfta och spara' })).not.toBeInTheDocument();
  expect(api.saveCalculation).not.toHaveBeenCalled();
});

it.each([
  { stage: 'sparning', refreshFlocks: false },
  { stage: 'flockomläsning', refreshFlocks: true },
])('behåller nya kontots utkast vid sen $stage från föregående konto', async ({ refreshFlocks }) => {
  storeCalculation(inputs, 'me');
  const client = new QueryClient();
  let releasePending!: () => void;
  if (refreshFlocks) {
    api.saveCalculation.mockResolvedValueOnce(saved);
    vi.spyOn(client, 'invalidateQueries').mockImplementationOnce(() => new Promise<void>(resolve => {
      releasePending = resolve;
    }));
  } else {
    api.saveCalculation.mockImplementationOnce(() => new Promise(resolve => {
      releasePending = () => resolve(saved);
    }));
  }

  function AccountSwitch() {
    const [accountId, setAccountId] = useState('me');
    return <>
      <button onClick={() => {
        storeCalculation({ ...inputs, hen_count: 4 }, 'other');
        setAccountId('other');
      }}>Byt konto</button>
      <EggCalculationPanel key={accountId} {...common} accountId={accountId} flocks={[]} flocksReady openComposer={openComposer} />
    </>;
  }

  render(<StrictMode><QueryClientProvider client={client}><MemoryRouter initialEntries={[CALCULATION_DESTINATION]}>
    <AccountSwitch />
  </MemoryRouter></QueryClientProvider></StrictMode>);

  const confirm = await screen.findByRole('button', { name: 'Bekräfta och spara' });
  if (refreshFlocks) fireEvent.change(screen.getByRole('combobox'), { target: { value: 'new' } });
  fireEvent.click(confirm);
  await waitFor(() => expect(releasePending).toBeTypeOf('function'));
  const previousCache = client.getQueryData(['egg-calculation', 'me']);
  fireEvent.click(screen.getByRole('button', { name: 'Byt konto' }));
  await screen.findByText('4 hönor · 20 ägg per vecka');
  await screen.findByRole('button', { name: 'Bekräfta och spara' });
  const newDraft = sessionStorage.getItem(DRAFT_KEY);
  expect(newDraft).toBeTruthy();

  await act(async () => releasePending());

  expect(sessionStorage.getItem(DRAFT_KEY)).toBe(newDraft);
  expect(screen.getByRole('button', { name: 'Bekräfta och spara' })).toBeEnabled();
  expect(client.getQueryData(['egg-calculation', 'me'])).toEqual(previousCache);
  expect(api.saveCalculation).toHaveBeenCalledTimes(1);
});

it('shows Agda in the dashboard only after the week and remembers dismissal for this calculation', async () => {
  api.readCalculation.mockResolvedValue(saved);
  const before = mount('/app', '2026-12-25');
  await waitFor(() => expect(api.readCalculation).toHaveBeenCalled());
  expect(screen.queryByText('Agda följer upp din äggkalkyl')).toBeNull();
  before.unmount();
  mount('/app');
  await screen.findByText('Agda följer upp din äggkalkyl');
  expect(screen.getByText(/0 av 7 dagar loggade/)).toBeInTheDocument();
  fireEvent.click(screen.getByText('Dölj här'));
  expect(screen.queryByText('Agda följer upp din äggkalkyl')).toBeNull();
  expect(localStorage.getItem('u:me:last-egg-calculation-review')).toBe('testdraft');
});

it('skiljer utebliven värpning från en verklig kostnad på noll kronor per ägg', () => {
  mount('/verktyg/aggkalkylator');
  const unitCost = screen.getByText('Kostnad per ägg').parentElement;
  const eggs = screen.getByLabelText('Ägg per höna/vecka');
  expect(unitCost).toHaveTextContent('3.70 kr');

  fireEvent.change(eggs, { target: { value: '0' } });
  expect(unitCost).toHaveTextContent('Utan ägg går det inte att räkna ut ett styckpris.');
  expect(unitCost).not.toHaveTextContent('0.00 kr');
  expect(screen.getByText('Total kostnad/mån').parentElement).toHaveTextContent('400 kr');

  fireEvent.change(screen.getByLabelText('Foderkostnad (kr/mån)'), { target: { value: '0' } });
  fireEvent.change(screen.getByLabelText('Övriga kostnader (kr/mån)'), { target: { value: '0' } });
  expect(unitCost).not.toHaveTextContent('0.00 kr');
  fireEvent.change(eggs, { target: { value: '5' } });
  expect(unitCost).toHaveTextContent('0.00 kr');
  expect(unitCost).not.toHaveTextContent('Utan ägg');
});

it('visar inget oändligt styckpris för ett extremt litet antal ägg', () => {
  mount('/verktyg/aggkalkylator');
  fireEvent.change(screen.getByLabelText('Ägg per höna/vecka'), { target: { value: '1e-310' } });
  const unitCost = screen.getByText('Kostnad per ägg').parentElement;
  expect(unitCost).not.toHaveTextContent(/Infinity|NaN/);
  expect(unitCost).toHaveTextContent('Kontrollera antalet ägg.');
});

it('ber om kontroll av befintligt plock utan att föreslå ett nytt för samma dag', async () => {
  api.readCalculation.mockResolvedValue(saved);
  const client = new QueryClient();
  const eggs = [{ date: saved.started_on, count: -1, flock_id: null }] as EggLog[];
  render(<QueryClientProvider client={client}><MemoryRouter>
    <EggCalculationPanel {...common} today="2026-12-26" eggs={eggs} flocks={[]} flocksReady openComposer={openComposer} />
  </MemoryRouter></QueryClientProvider>);
  await screen.findByText('Agda följer upp din äggkalkyl');
  expect(screen.getByText(/Kontrollera antalet ägg i befintliga plock för 2026-12-19/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /^Logga/ })).toBeNull();
  expect(openComposer).not.toHaveBeenCalled();
});
