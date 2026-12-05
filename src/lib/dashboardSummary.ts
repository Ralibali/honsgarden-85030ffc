import { addDaysIso } from '@/lib/isoDay';

interface EggRow {
  date: string;
  count: number;
}

/** A missing day is unknown. A recorded zero is a checked, egg-free day. */
export function buildDashboardWeek(rows: EggRow[], today: string) {
  const totals = new Map<string, number>();
  for (const row of rows) {
    if (!Number.isFinite(row.count) || row.count < 0) continue;
    totals.set(row.date, (totals.get(row.date) ?? 0) + row.count);
  }
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = addDaysIso(today, index - 6)!;
    return { date, count: totals.get(date) ?? 0, logged: totals.has(date), isToday: date === today };
  });
  return {
    days,
    total: days.reduce((sum, day) => sum + day.count, 0),
    loggedDays: days.filter((day) => day.logged).length,
    max: Math.max(1, ...days.map((day) => day.count)),
  };
}

/** The quick correction must never target a zero record or another member's egg. */
export function ownTodayEggIds(
  rows: (EggRow & { id: string; user_id: string; created_at: string })[],
  today: string,
  userId: string | undefined,
) {
  return rows
    .filter((row) => row.date === today && row.count > 0 && row.user_id === userId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((row) => row.id);
}
