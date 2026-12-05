import { describe, expect, it } from 'vitest';
import { buildDashboardWeek, ownTodayEggIds } from '@/lib/dashboardSummary';

describe('dashboard week', () => {
  it('distinguishes an egg-free check from an unknown day and sums repeated logs', () => {
    const week = buildDashboardWeek([
      { date: '2026-12-01', count: 2 },
      { date: '2026-12-01', count: 3 },
      { date: '2026-12-03', count: 0 },
      { date: '2026-12-04', count: -1 },
      { date: '2026-12-05', count: 1 },
      { date: '2026-12-06', count: 80 },
      { date: '2026-11-27', count: 50 },
    ], '2026-12-05');
    expect(week.total).toBe(6);
    expect(week.loggedDays).toBe(3);
    expect(week.days.find((day) => day.date === '2026-12-03')).toMatchObject({ count: 0, logged: true });
    expect(week.days.find((day) => day.date === '2026-12-04')).toMatchObject({ count: 0, logged: false });
    expect(week.days.at(-1)).toMatchObject({ count: 1, isToday: true });
  });

  it('advances across year boundaries without treating tomorrow as logged today', () => {
    const week = buildDashboardWeek([{ date: '2026-12-31', count: 3 }], '2027-01-01');
    expect(week.days.map((day) => day.date)).toEqual([
      '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01',
    ]);
    expect(week.days.at(-1)).toMatchObject({ logged: false, count: 0 });
  });
});

describe('quick egg correction', () => {
  it('selects only the current member’s positive records, newest first', () => {
    const row = { date: '2026-12-05', user_id: 'me', count: 1, created_at: '2026-12-05T07:00:00Z' };
    expect(ownTodayEggIds([
      { ...row, id: 'early' },
      { ...row, id: 'other', user_id: 'other' },
      { ...row, id: 'zero', count: 0 },
      { ...row, id: 'yesterday', date: '2026-12-04' },
      { ...row, id: 'latest', created_at: '2026-12-05T15:00:00Z' },
    ], '2026-12-05', 'me')).toEqual(['latest', 'early']);
    expect(ownTodayEggIds([{ ...row, id: 'early' }], '2026-12-05', undefined)).toEqual([]);
  });
});
