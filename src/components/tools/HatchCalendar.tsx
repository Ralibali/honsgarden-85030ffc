import { useState } from 'react';
import { formatSvDate, parseIsoDate } from '@/lib/tools/hatchCalculator';
import { hatchCalendarDays, hatchDateFor } from '@/lib/tools/hatchCalendar';

function longDate(iso: string) {
  return parseIsoDate(iso)?.toLocaleDateString('sv-SE', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  }) ?? iso;
}

/** Publik kläckningskalender: dag 0–21, med datum när startdagen är vald. */
export default function HatchCalendar() {
  const [startDate, setStartDate] = useState('');
  const days = hatchCalendarDays(startDate);
  const hatchDate = hatchDateFor(startDate);

  return (
    <section id="kalender" aria-labelledby="kalender-rubrik" className="scroll-mt-24 mx-auto my-8 w-full max-w-3xl px-5 sm:px-6">
      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-8">
        <h2 id="kalender-rubrik" className="mb-4 font-serif text-2xl text-foreground">Räkna ut kläckdagen</h2>
        <label className="grid gap-1 text-sm font-medium text-foreground">
          När lades äggen till ruvning?
          <input
            type="date"
            className="h-12 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-base sm:max-w-sm"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
          />
        </label>
        <output aria-live="polite" className="mt-4 block text-foreground">
          {hatchDate
            ? <>Beräknad kläckdag: <strong className="font-serif text-xl">{longDate(hatchDate)}</strong></>
            : 'Välj ett datum så fylls kalendern i.'}
        </output>
        <table className="mt-5 w-full border-collapse text-left text-sm">
          <caption className="sr-only">Kläckningskalender för hönsägg, dag 0 till 21</caption>
          <thead>
            <tr className="border-b border-border text-muted-foreground">
              <th scope="col" className="w-12 py-2 pr-2 font-medium">Dag</th>
              {hatchDate && <th scope="col" className="w-28 py-2 pr-3 font-medium">Datum</th>}
              <th scope="col" className="py-2 font-medium">Att göra</th>
            </tr>
          </thead>
          <tbody>
            {days.map(({ day, date, task, milestone }) => (
              <tr key={day} style={{ verticalAlign: 'top' }} className={`border-b border-border/50 ${milestone ? 'bg-primary/5 font-medium text-foreground' : 'text-muted-foreground'}`}>
                <th scope="row" className="py-2 pl-1 pr-2 font-medium">{day}</th>
                {date && <td className="whitespace-nowrap py-2 pr-3">{formatSvDate(date)}</td>}
                <td className="py-2 pr-1">{task}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-4 text-sm text-muted-foreground">
          Startdagen är dag 0. Vänd äggen minst tre gånger per dygn fram till dag 18. Kalendern gäller hönsägg i kläckmaskin. Följ maskinens anvisning om den säger något annat.
          En ruvande höna vänder äggen själv.
        </p>
        <p className="mt-3 text-sm">
          <a className="font-medium text-primary underline" href="/blogg/klacka-agg">Så kläcker du ägg: temperatur, luftfuktighet och utrustning</a>
        </p>
        <p className="mt-2 text-sm">
          <a className="font-medium text-primary underline" href="/blogg/aggklackningsmaskin">Jämför tre äggkläckningsmaskiner</a>
        </p>
      </div>
    </section>
  );
}
