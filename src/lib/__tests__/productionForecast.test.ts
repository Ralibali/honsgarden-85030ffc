import { describe, expect, it } from 'vitest';
import { presentForecast, type ForecastReport } from '@/lib/productionForecast';

const report: ForecastReport = {
  today: '2026-03-29',
  days: { '2026-03-27': 0, '2026-03-29': 3 },
  recorded: 2,
  recent: 2,
  average: 1.5,
  slope: 0,
  intercept: 3,
  week: null,
  month: null,
  low: null,
  high: null,
  goal: null,
  score: null,
};

describe('värpkurvans kalenderdagar', () => {
  it('preserves zero and gaps across the clock change when the forecast is paused', () => {
    const result = presentForecast(report);
    expect(result.series.slice(-3).map((p) => p.actual)).toEqual([0, null, 3]);
    expect(result.series.at(0)?.date).toBe('2026-03-02');
    expect(result.series.every((p) => p.forecast === null)).toBe(true);
  });

  it('shows a genuine zero prediction and starts the seven-day horizon tomorrow', () => {
    const result = presentForecast({
      ...report,
      days: {},
      recorded: 14,
      recent: 3,
      intercept: 0,
      week: 0,
      month: 0,
      low: 0,
      high: 0,
    });
    expect(result.hasEnoughData).toBe(true);
    expect(result.series[27]).toMatchObject({ date: report.today, actual: null, forecast: null });
    expect(result.series[28]).toMatchObject({ date: '2026-03-30', actual: null, forecast: 0 });
    expect(result.series.at(-1)?.date).toBe('2026-04-12');
  });
});
