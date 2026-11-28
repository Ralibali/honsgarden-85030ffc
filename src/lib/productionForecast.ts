import { addDaysIso } from '@/lib/isoDay';

export interface ForecastIssue {
  start: string;
  end: string;
  estimate: number;
  low: number;
  high: number;
  recorded: number;
  actual: number | null;
}

export interface ForecastReport {
  today: string;
  days: Record<string, number>;
  recorded: number;
  recent: number;
  average: number | null;
  slope: number | null;
  intercept: number | null;
  week: number | null;
  month: number | null;
  low: number | null;
  high: number | null;
  score: ForecastIssue | null;
  goal: { target: number; period: string; progress: number } | null;
}

const fmt = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export function forecastDayLabel(day: string) {
  return fmt.format(new Date(day + 'T12:00:00Z'));
}

export function presentForecast(report: ForecastReport) {
  const eligible = report.week !== null;
  const predict = (offset: number) => Math.max(0, (report.intercept ?? 0) + offset * (report.slope ?? 0));
  const series = Array.from({ length: eligible ? 42 : 28 }, (_, index) => {
    const offset = index - 27;
    const date = addDaysIso(report.today, offset)!;
    const actual = report.days[date] ?? null;
    return {
      date,
      label: forecastDayLabel(date),
      actual,
      forecast:
        eligible && offset > 0
          ? Math.round(10 * predict(offset)) / 10
          : eligible && offset === 0
          ? actual
          : null,
    };
  });
  let daysToReach: number | null = null;
  if (eligible && report.goal) {
    let remaining = report.goal.target - report.goal.progress;
    if (remaining <= 0) daysToReach = 0;
    for (let i = 1; remaining > 0 && i <= 365; i++) {
      remaining -= predict(i);
      if (remaining <= 0) daysToReach = i;
    }
  }
  const reachOnDate = daysToReach === null ? null : addDaysIso(report.today, daysToReach);
  return {
    hasEnoughData: eligible,
    daysWithData: report.recorded,
    recentDays: report.recent,
    todayKey: report.today,
    avgPerDay: report.average,
    slopePerDay: report.slope,
    next7Total: report.week,
    next30Total: report.month,
    low: report.low,
    high: report.high,
    series,
    score: report.score,
    goal:
      eligible && report.goal
        ? {
            targetCount: report.goal.target,
            period: report.goal.period,
            progressEggs: report.goal.progress,
            reachOnDate,
            reachOnLabel: reachOnDate && forecastDayLabel(reachOnDate),
            daysToReach,
          }
        : null,
  };
}
