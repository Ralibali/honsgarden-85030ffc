import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EggFeedCostSupport } from '../EggFeedPriceSupport';
import PriceTiersEditor from '../PriceTiersEditor';
import CreateEggSaleListingDialog from '@/components/CreateEggSaleListingDialog';
import { estimateEggFeedCost } from '@/lib/eggFeedMargin';
import type { useEggFeedCost } from '@/hooks/useEggFeedCost';

const mock = vi.hoisted(() => ({ evidence: {} as ReturnType<typeof useEggFeedCost>, from: vi.fn(), toast: vi.fn() }));
vi.mock('@/hooks/useEggFeedCost', () => ({ useEggFeedCost: () => mock.evidence }));
vi.mock('@/hooks/use-toast', () => ({ toast: mock.toast }));
vi.mock('@/components/LegalReadinessChecklist', () => ({ default: () => null }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: mock.from } }));
const ready = estimateEggFeedCost([{ date: '2026-10-01', cost: 100 }, { date: '2026-10-21', cost: 150 }],
  [{ date: '2026-10-10', count: 60 }, { date: '2026-10-25', count: 3 }], '2026-10-30');
function show(element: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
}
beforeEach(() => {
  vi.clearAllMocks();
  mock.evidence = { status: 'ready', estimate: ready, retry: vi.fn() };
});
afterEach(cleanup);

describe('feed guidance in the existing price forms', () => {
  it('updates from the real price/carton fields without writing prices or orders', () => {
    show(<CreateEggSaleListingDialog />);
    fireEvent.click(screen.getByRole('button', { name: /Skapa säljsida/ }));
    const metrics = within(screen.getByLabelText('Grundprisets beräkning'));
    expect(metrics.getByText('40,00 kr')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Ägg per karta'), { target: { value: '6' } });
    expect(metrics.getByText('50,00 kr')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Pris per karta (kr) *'), { target: { value: '8' } });
    expect(metrics.getByText('−2,00 kr')).toBeInTheDocument();
    expect(screen.getByText('Priset täcker inte den uppskattade foderkostnaden.')).toBeVisible();
    expect(mock.from).not.toHaveBeenCalled();
  });
  it('shows each edited tier alongside the base price and uses the actual carton size', () => {
    show(<PriceTiersEditor listing={{ id: 'one', eggs_per_pack: 12, price_per_pack: 60, price_tiers: [
      { min_qty: 1, max_qty: 5, price_per_pack: 55 }, { min_qty: 6, max_qty: null, price_per_pack: 15 },
    ] }} />);
    expect(within(screen.getByLabelText('Grundprisets beräkning')).getByText('40,00 kr')).toBeVisible();
    expect(within(screen.getByLabelText('Prissteg 1 – pris och foder')).getByText('35,00 kr')).toBeVisible();
    expect(within(screen.getByLabelText('Prissteg 2 – pris och foder')).getByText('−5,00 kr')).toBeVisible();
    fireEvent.change(screen.getByDisplayValue('15'), { target: { value: '25' } });
    expect(within(screen.getByLabelText('Prissteg 2 – pris och foder')).getByText('5,00 kr')).toBeVisible();
    expect(mock.from).not.toHaveBeenCalled();
  });
  it('states the period, counts and limitations, including gaps in egg logging', () => {
    render(<EggFeedCostSupport price={60} packSize={12} evidence={mock.evidence} />);
    expect(screen.getByText('Beräkningsperiod: 2026-10-01–2026-10-20')).toBeVisible();
    expect(screen.getByText(/100,00 kr registrerat foder och tillskott \/ 60 ägg/)).toBeVisible();
    expect(screen.getByText(/Ägg finns registrerade på 1 av 20 dagar/)).toHaveTextContent('Dagar utan registrering är okända');
    expect(screen.getByText(/Förpackning, arbete och andra kostnader ingår inte/)).toBeVisible();
  });
  it.each(['loading', 'error', 'unavailable'] as const)('never displays a cached margin while evidence is %s', (status) => {
    const evidence = { ...mock.evidence, status };
    render(<EggFeedCostSupport price={60} packSize={12} evidence={evidence} />);
    const metrics = within(screen.getByLabelText('Grundprisets beräkning'));
    expect(metrics.getByText('5,00 kr')).toBeVisible();
    expect(metrics.getAllByText('—')).toHaveLength(2);
    if (status === 'error') {
      fireEvent.click(screen.getByRole('button', { name: 'Försök igen' }));
      expect(evidence.retry).toHaveBeenCalledOnce();
    }
  });
  it('keeps missing feed cost unknown and links to the existing journals', () => {
    render(<EggFeedCostSupport price={60} packSize={12} evidence={{ ...mock.evidence, estimate: { status: 'unavailable', reason: 'missing_cost' } }} />);
    expect(within(screen.getByLabelText('Grundprisets beräkning')).getAllByText('—')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Gå till foder' })).toHaveAttribute('href', '/app/feed');
    expect(screen.getByRole('link', { name: 'Gå till äggboken' })).toHaveAttribute('href', '/app/eggs');
    expect(screen.queryByText('0,00 kr')).not.toBeInTheDocument();
  });
  it('does not assume 12 eggs when the listing lacks a carton size', () => {
    render(<EggFeedCostSupport price={60} packSize={null} evidence={mock.evidence} />);
    expect(within(screen.getByLabelText('Grundprisets beräkning')).getAllByText('—')).toHaveLength(3);
  });
});
