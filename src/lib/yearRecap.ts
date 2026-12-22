/**
 * Mitt hönsår: vilket år rapporten gäller och när den lyfts på Idag.
 * Ren och testbar; bygger bara på användarens egna registreringar.
 */
import { isIsoDay } from '@/lib/isoDay';
import { RECAP_MIN_LOGGED_DAYS, type RecapEgg } from '@/lib/monthRecap';

export interface YearRecap {
  year: number;
  totalEggs: number;
}

/** Dag i december då årskortet börjar visas på Idag. Det ligger kvar till 31 januari. */
export const YEAR_RECAP_FIRST_DAY = 26;

/** Årets registreringar, med samma datakvalitetsregel som månadsöversikten. */
export function eggsInYear<T extends RecapEgg>(eggs: T[], year: number): T[] {
  return eggs.filter(({ date, count }) => isIsoDay(date) && date.startsWith(`${year}-`)
    && typeof count === 'number' && Number.isInteger(count) && count >= 0);
}

/**
 * Hela januari gäller rapporten året som just tog slut. Den som inte
 * loggade något då ser sitt nya år i stället för en tom rapport.
 */
export function recapYearFor(eggs: RecapEgg[], todayIso: string): number {
  const year = Number(todayIso.slice(0, 4));
  const isJanuary = todayIso.slice(5, 7) === '01';
  return isJanuary && eggsInYear(eggs, year - 1).length > 0 ? year - 1 : year;
}

/** Årskortet på Idag. Null utanför årsskiftet eller när året har för få loggade dagar. */
export function computeYearRecap(eggs: RecapEgg[], todayIso: string): YearRecap | null {
  if (!isIsoDay(todayIso)) return null;
  const [thisYear, month, day] = todayIso.split('-').map(Number);
  if (month !== 1 && !(month === 12 && day >= YEAR_RECAP_FIRST_DAY)) return null;

  const year = month === 1 ? thisYear - 1 : thisYear;
  const rows = eggsInYear(eggs, year);
  const totalEggs = rows.reduce((sum, row) => sum + (row.count ?? 0), 0);
  const loggedDays = new Set(rows.map((row) => row.date)).size;
  return loggedDays >= RECAP_MIN_LOGGED_DAYS && totalEggs > 0 ? { year, totalEggs } : null;
}
