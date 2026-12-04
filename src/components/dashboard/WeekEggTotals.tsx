import { useMemo } from 'react';
import { eggsByDay, eggWindowStats } from '@/lib/farmPulse';
import { addDaysIso } from '@/lib/isoDay';

const weekday = new Intl.DateTimeFormat('sv-SE', { weekday: 'short', timeZone: 'UTC' });

export default function WeekEggTotals({ eggs, today }: { eggs: { date: string; count: number }[]; today: string }) {
  const totals = useMemo(() => eggsByDay(eggs, today), [eggs, today]);
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = addDaysIso(today, index - 6)!;
    return { date, count: totals.get(date) };
  });
  const { eggs: total, loggedDays: logged } = eggWindowStats(totals, today, 0, 6);
  const previous = eggWindowStats(totals, today, 7, 13);
  const comparable = logged === 7 && previous.loggedDays === 7;
  const difference = total - previous.eggs;
  const max = Math.max(1, ...days.map((day) => day.count ?? 0));

  return (
    <div className="farm-week">
      <p className="farm-week__total"><strong>{total}</strong> ägg registrerade</p>
      <ul className="farm-week__days" aria-label="Ägg per dag">
        {days.map(({ date, count }) => (
          <li key={date}>
            <span className="sr-only">{date} · {count === undefined ? 'Ingen registrering' : `${count} ägg`}</span>
            <div className="farm-week__plot" aria-hidden="true">
              <span>{count ?? '–'}</span>
              <i style={{ height: `${((count ?? 0) / max) * 2.6}rem` }} />
            </div>
            <span aria-hidden="true">{weekday.format(new Date(date)).replace('.', '')}</span>
          </li>
        ))}
      </ul>
      <p className="farm-week__comparison">
        {comparable
          ? difference === 0 ? 'Lika många som föregående sju dagar' : `${Math.abs(difference)} ${difference > 0 ? 'fler' : 'färre'} än föregående sju dagar`
          : `${logged} av 7 dagar registrerade${logged < 7 ? ' · streck visar saknad registrering' : ''}`}
      </p>
    </div>
  );
}
