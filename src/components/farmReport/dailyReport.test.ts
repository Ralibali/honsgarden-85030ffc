import { describe, expect, it } from 'vitest';
import { addDaysIso } from '@/lib/isoDay';
import { buildDailyReport, type ReportBooking, type ReportProps, type ReportSale } from './dailyReport';

const base: ReportProps = {
  accountId: 'owner', today: '2026-03-30', eggs: [], hatchings: [], feedRecords: [],
};
const booked: ReportBooking = {
  seller_user_id: base.accountId, id: 'a', status: 'paid', payment_status: 'paid', packs: 2,
  paid_at: '2026-03-28T15:22:00Z', refunded_at: null, total_price_sek: 100, basket_amount: null,
};
const direct: ReportSale = {
  id: 'b', user_id: base.accountId, sale_date: '2026-03-10', paid: true, source_booking_id: null, amount: 25,
};
const feed = { user_id: base.accountId, date: '2026-03-02', cost: 250 };
const inputs = { ...base, feedRecords: [feed] };
const batch = {
  start_date: '2026-03-12', expected_hatch_date: '2026-04-02', egg_count: 7, outcome_date: null, status: 'incubating',
};
const week = (first: string, count: number) => Array.from({ length: 7 }, (_, i) => ({ date: addDaysIso(first, i)!, count }));

describe('Agdas rapport – dag och vecka', () => {
  it('jämför två hela kalenderveckor över sommartidsbytet och summerar flera plock samma dag', () => {
    const eggs = [...week('2026-03-16', 2), ...week('2026-03-23', 2), { date: '2026-03-29', count: 7 }, ...week(base.today, 99)];
    const [row] = buildDailyReport({ ...base, today: '2026-04-05', eggs });
    expect(row.title).toBe('21 ägg loggade förra veckan');
    expect(row.detail).toContain('50 % fler än veckan före (14 ägg)');
  });

  it('drar ingen slutsats vid luckor i någon av veckorna', () => {
    const eggs = [...week('2026-03-16', 1), ...week('2026-03-23', 0)];
    for (const partial of [eggs.slice(1), eggs.slice(0, -1)]) {
      const [row] = buildDailyReport({ ...base, eggs: partial });
      expect(row.detail).toContain('6 av 7');
      expect(row.detail).not.toContain('%');
    }
    expect(buildDailyReport({ ...base, eggs })[0].detail).toContain('100 % färre');
  });

  it('anger aldrig en procentuell förändring från noll', () => {
    const eggs = [...week('2026-03-16', 0), ...week('2026-03-23', 3)];
    expect(buildDailyReport({ ...base, eggs })[0].detail).toContain('0 ägg');
  });

  it('visar närmast pågående kläckning, inklusive artens intervall', () => {
    const hatchings = [batch, { ...batch, status: 'hatched' }, { ...batch, outcome_date: base.today },
      { ...batch, species: 'goose', start_date: '2026-02-28', expected_hatch_date: null }];
    const [upcoming] = buildDailyReport({ ...base, hatchings });
    expect(upcoming.detail).toContain('Gås');
    expect(upcoming.title).toBe('Kläckningen kan vara på gång');
    expect(buildDailyReport({ ...base, hatchings: [batch] })[0].title).toContain('om 3 dagar');
    expect(buildDailyReport({ ...base, today: '2026-04-02', hatchings: [batch] })[0].title).toContain('idag');
    expect(buildDailyReport({ ...base, today: '2026-04-06', hatchings })).toEqual([]);
  });

  it('visar inga föråldrade prognoser eller påhittade värden', () => {
    const forecast = { confidence: 'low' as const, stale: false, daysLeft: 9, runOutDate: '2026-04-08' };
    expect(buildDailyReport(base)).toEqual([]);
    expect(buildDailyReport({ ...base, today: '2026-02-30', forecast })).toEqual([]);
    expect(buildDailyReport({ ...base, forecast: { ...forecast, stale: true } })).toEqual([]);
    expect(buildDailyReport({ ...base, forecast })[0].title).toContain('9 dagar');
  });
});

describe('Agdas rapport – äggboden', () => {
  it('skiljer på att bekräfta, packa och lämna ut', () => {
    const bookings = ['pending', 'confirmed', 'paid', 'packed', 'picked_up', 'cancelled', 'refunded', 'no_show']
      .map(status => ({ ...booked, id: status, status }));
    const rows = buildDailyReport(base, [...bookings, { ...booked, payment_status: 'refunded' }, { ...booked, seller_user_id: 'other' }]);
    expect(rows).toHaveLength(1);
    expect(rows[0].title).toBe('2 bokningar att förbereda');
    expect(rows[0].detail).toBe('4 kartor att packa · 1 bokning att bekräfta');
  });

  it('räknar betalade bokningar bara en gång och använder enbart egna inköp och intäkter', () => {
    const purchases = [feed, { ...feed, user_id: 'other' }, { ...feed, date: '2026-02-28' }];
    const bookings = [booked, { ...booked, payment_status: 'unpaid' }, { ...booked, status: 'no_show' },
      { ...booked, seller_user_id: 'other' }, { ...booked, refunded_at: base.today }, { ...booked, status: 'cancelled' }];
    const manual = [direct, { ...direct, source_booking_id: booked.id }, { ...direct, paid: false },
      { ...direct, sale_date: '2026-03-31' }, { ...direct, user_id: 'other' }];
    const rows = buildDailyReport({ ...base, feedRecords: purchases }, bookings, manual);
    expect(rows.find(row => row.kind === 'income')?.title).toContain('50 %');
  });

  it('använder betalningsdatum i lokal tid och pris vid köpet, inklusive äggkorgens pris', () => {
    const payments = ['2026-02-28T22:59Z', '2026-02-28T23:00Z', '2026-03-30T21:59Z', '2026-03-30T22:00Z']
      .map(date => ({ ...booked, status: 'picked_up', id: date, total_price_sek: null, basket_amount: 70, paid_at: date }));
    expect(buildDailyReport(inputs, payments, [], 'Europe/Stockholm')[0].title).toContain('56 %');
  });

  it('utelämnar täckning när underlaget saknas eller ett pris är okänt', () => {
    const unknownPrice = { ...booked, total_price_sek: null, status: 'picked_up' };
    expect(buildDailyReport(inputs, [unknownPrice], [direct])).toEqual([]);
    expect(buildDailyReport(inputs, [], undefined)).toEqual([]);
    expect(buildDailyReport(inputs, undefined, [direct])).toEqual([]);
    expect(buildDailyReport({ ...inputs, feedRecords: [feed, { ...feed, cost: null }] }, [], [direct])).toEqual([]);
    expect(buildDailyReport({ ...inputs, feedRecords: [{ ...feed, cost: 0 }] }, [], [direct])).toEqual([]);
    expect(buildDailyReport({ ...inputs, accountId: '' }, [booked], [direct])).toEqual([]);
  });
});
