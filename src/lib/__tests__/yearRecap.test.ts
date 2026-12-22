import { describe, expect, it } from 'vitest';
import type { RecapEgg } from '@/lib/monthRecap';
import { computeYearRecap, eggsInYear, recapYearFor } from '@/lib/yearRecap';

const days = (prefix: string, count: number, perDay = 3): RecapEgg[] =>
  Array.from({ length: count }, (_, i) => ({ date: `${prefix}-${String(i + 1).padStart(2, '0')}`, count: perDay }));

describe('recapYearFor', () => {
  const eggs = days('2026-06', 10);

  it.each([
    ['2026-12-31', 2026],
    ['2027-01-01', 2026],
    ['2027-01-31', 2026],
    ['2027-02-01', 2027],
  ])('visar rätt år den %s', (today, year) => {
    expect(recapYearFor(eggs, today)).toBe(year);
  });

  it('visar det nya året för den som började logga i januari', () => {
    expect(recapYearFor(days('2027-01', 5), '2027-01-10')).toBe(2027);
  });
});

describe('eggsInYear', () => {
  it('tar bara med årets giltiga registreringar, även äggfria dagar', () => {
    const kept = [{ date: '2026-01-01', count: 0 }, { date: '2026-12-31', count: 4 }];
    const dropped = [
      { date: '2025-12-31', count: 4 }, { date: '2027-01-01', count: 4 }, { date: '2026-02-30', count: 4 },
      { date: '2026-05-01', count: -1 }, { date: '2026-05-01', count: 1.5 }, { date: '2026-05-01', count: null }, { date: null, count: 4 },
    ];
    expect(eggsInYear([...kept, ...dropped], 2026)).toEqual(kept);
  });
});

describe('computeYearRecap', () => {
  const eggs = [...days('2026-06', 10), ...days('2027-01', 9)];

  it.each(['2026-12-26', '2026-12-31', '2027-01-01', '2027-01-31'])('summerar 2026 den %s', (today) => {
    expect(computeYearRecap(eggs, today)).toEqual({ year: 2026, totalEggs: 30 });
  });

  it.each(['2026-12-25', '2027-02-01', '2026-06-30', 'trasigt'])('visar inget kort den %s', (today) => {
    expect(computeYearRecap(eggs, today)).toBeNull();
  });

  it('kräver fem olika loggade dagar och minst ett ägg', () => {
    const sameDay = Array.from({ length: 9 }, () => ({ date: '2026-06-01', count: 2 }));
    expect(computeYearRecap(sameDay, '2026-12-28')).toBeNull();
    expect(computeYearRecap(days('2026-06', 4), '2026-12-28')).toBeNull();
    expect(computeYearRecap(days('2026-06', 9, 0), '2026-12-28')).toBeNull();
    expect(computeYearRecap(days('2026-06', 5), '2026-12-28')).toEqual({ year: 2026, totalEggs: 15 });
  });

  it('visar inget halvfärdigt 2027 i januari för ett nytt konto', () => {
    expect(computeYearRecap(days('2027-01', 9), '2027-01-20')).toBeNull();
  });
});
