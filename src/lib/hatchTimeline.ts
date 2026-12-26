import { hatchSpecies, isSpecies } from './hatchSpecies';
import { addDaysIso, daysBetweenIso } from './isoDay';
import { computeHatchPlan, formatSvDate } from './tools/hatchCalculator';

type Input = { species?: string | null; start_date: string; expected_hatch_date?: string | null };

export function hatchTimeline(batch: Input, today: string) {
  const species = isSpecies(batch.species) ? batch.species : 'chicken';
  const descriptor = hatchSpecies[species];
  // Retain an explicit date on existing records even when it differs from today's default.
  const span = daysBetweenIso(batch.start_date, batch.expected_hatch_date ?? '');
  const duration = span !== null && span >= 10 && span <= 40 ? span : descriptor.days;
  const plan = computeHatchPlan(batch.start_date, duration);
  const elapsed = daysBetweenIso(batch.start_date, today);
  if (!plan || elapsed == null) return null;
  const lastDay = duration === descriptor.days ? descriptor.maxDays : duration;
  const end = addDaysIso(batch.start_date, lastDay)!;
  const dates = formatSvDate(plan.hatchDate) + (lastDay > duration ? ' – ' + formatSvDate(end) : '');
  const milestones =
    species === 'chicken' && duration === 21 ? plan.milestones.filter((m) => m.kind === 'action') : [];
  return { descriptor, elapsed, duration, lastDay, dates, end, first: plan.hatchDate, milestones };
}

export function hatchSummary(t: NonNullable<ReturnType<typeof hatchTimeline>>) {
  const remaining = t.duration - t.elapsed;
  if (t.elapsed < 0) return 'Planerad start om ' + -t.elapsed + (-t.elapsed === 1 ? ' dag' : ' dagar');
  if (t.elapsed > t.lastDay) return 'Dags att följa upp';
  if (remaining <= 0)
    return t.lastDay === t.duration ? 'Beräknad kläckdag idag' : 'Inom beräknad kläckperiod';
  return (
    remaining +
    (remaining === 1 ? ' dag' : ' dagar') +
    (t.duration === t.lastDay ? ' kvar' : ' till kläckperioden')
  );
}
