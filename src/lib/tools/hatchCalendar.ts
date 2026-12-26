import { CHICKEN_INCUBATION_DAYS, computeHatchPlan, parseIsoDate, toIsoDate } from './hatchCalculator';

export interface HatchCalendarDay {
  /** Dygn sedan start (start = dag 0). */
  day: number;
  /** ISO-datum, eller null innan besökaren har valt ett giltigt startdatum. */
  date: string | null;
  task: string;
  /** Dagar med ett eget moment, utöver den dagliga vändningen. */
  milestone: boolean;
}

const MILESTONES: Record<number, string> = {
  0: 'Lägg in äggen.',
  7: 'Vänd äggen. Lys dem för att se om de utvecklas.',
  14: 'Vänd äggen. Lys dem en andra gång.',
  18: 'Sluta vända. Höj luftfuktigheten enligt maskinens anvisning.',
  19: 'Låt maskinen vara stängd.',
  20: 'De första kycklingarna kan börja picka hål.',
  21: 'Beräknad kläckdag. Någon dags variation är vanligt.',
};

/** Dag 0–21 för hönsägg. Utan giltigt startdatum visas dagarna utan datum. */
export function hatchCalendarDays(startIso = ''): HatchCalendarDay[] {
  const start = parseIsoDate(startIso);
  return Array.from({ length: CHICKEN_INCUBATION_DAYS + 1 }, (_, day) => ({
    day,
    date: start ? toIsoDate(new Date(start.getTime() + day * 24 * 60 * 60 * 1000)) : null,
    task: MILESTONES[day] ?? 'Vänd äggen.',
    milestone: day in MILESTONES && day !== 19,
  }));
}

export function hatchDateFor(startIso: string): string | null {
  return computeHatchPlan(startIso)?.hatchDate ?? null;
}
