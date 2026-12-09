import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { MonthRecap } from '@/lib/monthRecap';
import MonthRecapShare from '@/components/dashboard/MonthRecapShare';

const mocks = vi.hoisted(() => ({
  native: false, fileShare: false, owner: 'u1',
  png: vi.fn(), download: vi.fn(), shareFile: vi.fn(), shareText: vi.fn(), track: vi.fn(), copy: vi.fn(), revoke: vi.fn(),
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: mocks.owner } }) }));
vi.mock('@/lib/nativePlatform', () => ({ isNativePlatform: () => mocks.native }));
vi.mock('@/lib/analytics', () => ({ trackEvent: (...args: unknown[]) => mocks.track(...args) }));
vi.mock('@/lib/recapShare', async () => ({
  ...await vi.importActual<typeof import('@/lib/recapShare')>('@/lib/recapShare'),
  renderRecapSharePng: (...args: unknown[]) => mocks.png(...args),
  canShareRecapFile: () => mocks.fileShare,
  downloadRecapFile: (...args: unknown[]) => mocks.download(...args),
  shareRecapFile: (...args: unknown[]) => mocks.shareFile(...args),
  shareRecapText: (...args: unknown[]) => mocks.shareText(...args),
}));

const recap: MonthRecap = {
  monthKey: '2026-11', monthLabel: 'november', previousMonthLabel: 'oktober',
  totalEggs: 12, loggedDays: 6, bestDay: null, changePct: null, topHen: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.native = false; mocks.fileShare = false; mocks.owner = 'u1';
  mocks.png.mockResolvedValue(new Blob(['png'], { type: 'image/png' }));
  mocks.shareFile.mockResolvedValue('shared'); mocks.shareText.mockResolvedValue('shared');
  mocks.copy.mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: mocks.copy } });
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:recap-preview') });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: mocks.revoke });
});
afterEach(() => cleanup());

async function openShare(demo = false) {
  const view = render(<MonthRecapShare recap={recap} demo={demo} />);
  fireEvent.click(screen.getByRole('button', { name: 'Dela månadsbild' }));
  await screen.findByRole('img', { name: /12 registrerade ägg på 6 av 30 dagar/ });
  return view;
}

describe('Månadsbildens dialog', () => {
  it('förhandsvisar den exakta PNG-filen innan något exporteras och frisläpper den vid stängning', async () => {
    await openShare();
    expect(mocks.download).not.toHaveBeenCalled();
    const preview = screen.getByRole('img');
    expect(preview).toHaveAttribute('src', 'blob:recap-preview');
    fireEvent.click(screen.getByRole('button', { name: 'Spara bild' }));
    expect(mocks.download.mock.calls[0][0]).toMatchObject({ name: 'honsgarden-2026-11.png', type: 'image/png' });
    expect(screen.getByText('Nedladdningen har startats.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Stäng' }));
    await waitFor(() => expect(mocks.revoke).toHaveBeenCalledWith('blob:recap-preview'));
  });

  it('kopierar korrekt text och mäter aldrig användarens antal eller identifierare', async () => {
    await openShare();
    fireEvent.click(screen.getByRole('button', { name: 'Kopiera text och länk' }));
    await screen.findByText('Text och länk kopierade.');
    expect(mocks.copy.mock.calls[0][0]).toContain('12 registrerade ägg på 6 av 30 dagar');
    expect(mocks.copy.mock.calls[0][0]).toContain('https://honsgarden.se/demo?source=month_recap_share');
    expect(mocks.track.mock.calls).toEqual([
      ['Recap Share Opened', { example: 'no' }], ['Recap Link Copied', { example: 'no' }],
    ]);
  });

  it('erbjuder markerbar text om urklipp nekas och påstår inte att kopiering lyckats', async () => {
    mocks.copy.mockRejectedValue(new Error('permission denied'));
    await openShare();
    fireEvent.click(screen.getByRole('button', { name: 'Kopiera text och länk' }));
    await screen.findByText('Markera och kopiera texten nedan.');
    expect(screen.getByRole('textbox', { name: 'Text att dela' })).toBeVisible();
    expect(mocks.track).not.toHaveBeenCalledWith('Recap Link Copied', expect.anything());
  });

  it('respekterar avbruten systemdelning utan kopiering eller nedladdning', async () => {
    mocks.fileShare = true;
    mocks.shareFile.mockResolvedValue('cancelled');
    await openShare();
    fireEvent.click(screen.getByRole('button', { name: 'Dela bild' }));
    await waitFor(() => expect(mocks.shareFile).toHaveBeenCalled());
    expect(mocks.copy).not.toHaveBeenCalled();
    expect(mocks.download).not.toHaveBeenCalled();
    expect(mocks.track).not.toHaveBeenCalledWith('Recap Exported', expect.anything());
  });

  it('ger native utan fildelning en sanningsenlig textreserv i stället för en låtsasnedladdning', async () => {
    mocks.native = true;
    await openShare();
    expect(screen.queryByRole('button', { name: 'Spara bild' })).not.toBeInTheDocument();
    expect(screen.getByText(/PNG-bilden kan sparas när du använder Hönsgården i webbläsaren/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Kopiera text och länk' })).toBeEnabled();
  });

  it('märker demoexporten och stänger personliga förhandsvisningar vid kontobyte', async () => {
    const view = await openShare(true);
    expect(screen.getByRole('img').getAttribute('alt')).toContain('Exempeldata');
    mocks.owner = 'u2';
    view.rerender(<MonthRecapShare recap={recap} demo />);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(mocks.revoke).toHaveBeenCalled();
  });

  it('behåller textdelning när bildskapandet misslyckas', async () => {
    mocks.png.mockRejectedValue(new Error('canvas unavailable'));
    render(<MonthRecapShare recap={recap} />);
    fireEvent.click(screen.getByRole('button', { name: 'Dela månadsbild' }));
    await screen.findByText('Bilden kunde inte skapas. Text och länk går fortfarande att dela.');
    expect(screen.getByRole('button', { name: 'Spara bild' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Kopiera text och länk' }));
    await screen.findByText('Text och länk kopierade.');
  });

  it('räknar inte sena kopieringssvar på ett annat konto', async () => {
    let finish!: () => void;
    mocks.copy.mockImplementation(() => new Promise<void>(resolve => { finish = resolve; }));
    const view = await openShare();
    fireEvent.click(screen.getByRole('button', { name: 'Kopiera text och länk' }));
    mocks.owner = 'u2';
    view.rerender(<MonthRecapShare recap={recap} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await act(async () => finish());
    expect(mocks.track).not.toHaveBeenCalledWith('Recap Link Copied', expect.anything());
  });
});
