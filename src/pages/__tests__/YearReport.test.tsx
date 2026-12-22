import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import YearReport from '@/pages/YearReport';

const mocks = vi.hoisted(() => ({
  native: false, eggs: [] as { date: string; count: number }[],
  track: vi.fn(), toast: vi.fn(), download: vi.fn(), copy: vi.fn(), share: vi.fn(),
}));
vi.mock('@/lib/api', () => ({ api: {
  getEggs: async () => mocks.eggs,
  getHens: async () => ['h1', 'h2'].map((id) => ({ id, is_active: true, hen_type: 'hen' })),
  getFeedStatistics: async () => null,
} }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1', name: 'Karin' } }) }));
vi.mock('@/hooks/use-toast', () => ({ toast: (...args: unknown[]) => mocks.toast(...args) }));
vi.mock('@/lib/analytics', () => ({ trackEvent: (...args: unknown[]) => mocks.track(...args) }));
vi.mock('@/lib/nativePlatform', () => ({ isNativePlatform: () => mocks.native }));
vi.mock('@/lib/recapShare', async () => ({
  ...await vi.importActual<typeof import('@/lib/recapShare')>('@/lib/recapShare'),
  downloadRecapFile: (...args: unknown[]) => mocks.download(...args),
}));

const eggs2026 = [1, 2, 3, 4, 5, 6].map((day) => ({ date: `2026-06-0${day}`, count: 200 }));
const LINK = 'https://honsgarden.se/demo?source=year_recap_share';

function setNavigator(key: 'share' | 'canShare' | 'clipboard', value: unknown) {
  Object.defineProperty(navigator, key, { configurable: true, value });
}

async function open(today = '2027-01-03') {
  vi.setSystemTime(new Date(`${today}T10:00:00`));
  render(<QueryClientProvider client={new QueryClient()}><YearReport /></QueryClientProvider>);
  return screen.findByRole('heading', { level: 1 });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.clearAllMocks();
  mocks.native = false;
  mocks.eggs = [...eggs2026, { date: '2027-01-02', count: 7 }];
  mocks.copy.mockResolvedValue(undefined);
  mocks.share.mockResolvedValue(undefined);
  setNavigator('share', mocks.share);
  setNavigator('canShare', () => true);
  setNavigator('clipboard', { writeText: mocks.copy });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(new Blob(['png'], { type: 'image/png' })));
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); setNavigator('share', undefined); setNavigator('canShare', undefined); });

describe('Mitt hönsår', () => {
  it('visar 2026 till och med januari', async () => {
    expect(await open('2027-01-31')).toHaveTextContent('Mitt hönsår 2026');
    expect(screen.getByText('1200')).toBeInTheDocument();
    expect(screen.getByText('Ägg 2026')).toBeInTheDocument();
  });

  it('visar det nya året från 1 februari', async () => {
    expect(await open('2027-02-01')).toHaveTextContent('Mitt hönsår 2027');
    expect(screen.getByText('Ägg 2027')).toBeInTheDocument();
  });

  it('delar bilden med året och länken och mäter utan äggantal eller namn', async () => {
    await open();
    fireEvent.click(await screen.findByRole('button', { name: 'Dela bild' }));
    await waitFor(() => expect(mocks.track).toHaveBeenCalledWith('Year Recap Exported', { method: 'native_image' }));
    const shared = mocks.share.mock.calls[0][0];
    expect(shared.files[0]).toMatchObject({ name: 'honsar-2026.png', type: 'image/png' });
    expect(shared.text).toMatch(/^Mina höns värpte 1\s200 ägg under 2026!/);
    expect(shared.text).toContain(LINK);
    expect(mocks.track.mock.calls).toEqual([['Year Recap Viewed'], ['Year Recap Exported', { method: 'native_image' }]]);
  });

  it('räknar inte en avbruten delning', async () => {
    mocks.share.mockRejectedValue(new DOMException('Avbruten', 'AbortError'));
    await open();
    fireEvent.click(await screen.findByRole('button', { name: 'Dela bild' }));
    await waitFor(() => expect(mocks.share).toHaveBeenCalled());
    await Promise.resolve();
    expect(mocks.toast).not.toHaveBeenCalled();
    expect(mocks.track).not.toHaveBeenCalledWith('Year Recap Exported', expect.anything());
  });

  it('erbjuder nedladdning på webben när bilden inte går att dela', async () => {
    setNavigator('share', undefined);
    await open();
    expect(screen.queryByRole('button', { name: 'Dela bild' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ladda ned bild' }));
    expect(mocks.download.mock.calls[0][0]).toMatchObject({ name: 'honsar-2026.png' });
    expect(mocks.track).toHaveBeenCalledWith('Year Recap Exported', { method: 'download' });
  });

  it('påstår inte att bilden sparats i en app utan fildelning', async () => {
    mocks.native = true;
    setNavigator('share', undefined);
    await open();
    expect(screen.queryByRole('button', { name: 'Dela bild' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ladda ned bild' })).not.toBeInTheDocument();
    expect(screen.getByText('Bilden kan sparas när du använder Hönsgården i webbläsaren.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Kopiera text och länk' }));
    await waitFor(() => expect(mocks.track).toHaveBeenCalledWith('Year Recap Link Copied'));
    expect(mocks.copy.mock.calls[0][0]).toContain(LINK);
    expect(mocks.download).not.toHaveBeenCalled();
  });

  it('mäter inte en kopiering som nekas', async () => {
    mocks.copy.mockRejectedValue(new Error('denied'));
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Kopiera text och länk' }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' })));
    expect(mocks.track).not.toHaveBeenCalledWith('Year Recap Link Copied');
  });
});
