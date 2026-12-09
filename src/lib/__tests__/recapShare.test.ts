import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildRecapShareData, canShareRecapFile, shareRecapFile, shareRecapText } from '@/lib/recapShare';
import type { MonthRecap } from '@/lib/monthRecap';

const recap: MonthRecap = {
  monthKey: '2026-11', monthLabel: 'november', previousMonthLabel: 'oktober',
  totalEggs: 18, loggedDays: 6, bestDay: { date: '2026-11-03', count: 6 },
  changePct: 20, topHen: { name: 'Privat hönnamn', eggs: 10 },
};
const file = new File(['png'], 'recap.png', { type: 'image/png' });
afterEach(() => vi.unstubAllGlobals());

describe('Månadsbildens underlag', () => {
  it('anger registrerade ägg och verklig täckning utan namn, gissningar eller extra fält', () => {
    const data = buildRecapShareData(recap)!;
    expect(data).toMatchObject({ eggs: 18, loggedDays: 6, calendarDays: 30, period: 'November 2026', example: false });
    expect(data.caption).toContain('18 registrerade ägg på 6 av 30 dagar');
    expect(data.caption).toContain('Dagar utan registrering ingår inte i summan');
    expect(data.url).toBe('https://honsgarden.se/demo?source=month_recap_share');
    expect(JSON.stringify(data)).not.toContain('Privat hönnamn');
    expect(JSON.stringify(data)).not.toContain('changePct');
    expect(data.filename).toBe('honsgarden-2026-11.png');
  });

  it('märker all provdata och klarar skottår och äggfria månader', () => {
    const data = buildRecapShareData({ ...recap, monthKey: '2028-02', totalEggs: 0, loggedDays: 29 }, true)!;
    expect(data).toMatchObject({ eggs: 0, calendarDays: 29, example: true, filename: 'honsgarden-2028-02-exempel.png' });
    expect(data.alt).toContain('Exempeldata');
    expect(data.caption).toContain('Exempel från Hönsgården');
  });

  it.each([
    { monthKey: '2026-13' }, { monthKey: '2026-11-01' }, { totalEggs: -1 },
    { totalEggs: Infinity }, { totalEggs: 1.5 }, { loggedDays: 0 }, { loggedDays: 31 },
  ])('avvisar ett orimligt underlag %j', patch => {
    expect(buildRecapShareData({ ...recap, ...patch })).toBeNull();
  });
});

describe('Delningsförmåga och avbrott', () => {
  it('kräver uttryckligt stöd för fildelning', () => {
    vi.stubGlobal('navigator', { share: vi.fn() });
    expect(canShareRecapFile(file)).toBe(false);
    vi.stubGlobal('navigator', { share: vi.fn(), canShare: () => { throw new Error('unsupported'); } });
    expect(canShareRecapFile(file)).toBe(false);
    vi.stubGlobal('navigator', { share: vi.fn(), canShare: ({ files }: ShareData) => files?.[0] === file });
    expect(canShareRecapFile(file)).toBe(true);
  });

  it('lämnar användarens valda bild och samma text till native share', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { share });
    const data = buildRecapShareData(recap)!;
    await expect(shareRecapFile(file, data)).resolves.toBe('shared');
    expect(share).toHaveBeenCalledWith({ files: [file], title: 'November 2026 · Hönsgården', text: data.caption });
  });

  it('avbruten fil- eller textdelning räknas inte som framgång', async () => {
    vi.stubGlobal('navigator', { share: vi.fn().mockRejectedValue(new DOMException('Avbruten', 'AbortError')) });
    const data = buildRecapShareData(recap)!;
    await expect(shareRecapFile(file, data)).resolves.toBe('cancelled');
    await expect(shareRecapText(data)).resolves.toBe('cancelled');
  });

  it('låter behörighetsfel visas i gränssnittet utan automatisk reservåtgärd', async () => {
    vi.stubGlobal('navigator', { share: vi.fn().mockRejectedValue(new DOMException('Nekad', 'NotAllowedError')) });
    await expect(shareRecapFile(file, buildRecapShareData(recap)!)).rejects.toMatchObject({ name: 'NotAllowedError' });
  });
});
