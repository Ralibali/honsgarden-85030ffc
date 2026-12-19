import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { addDaysIso, isIsoDay } from '@/lib/isoDay';
import { todayLocal } from '@/lib/datetime';
import { hatchSpecies, isSpecies, type Species } from '@/lib/hatchSpecies';
import { speciesPlan } from '@/lib/tools/hatchResults';
import { trackEvent } from '@/lib/analytics';
import ContentSources from '@/components/content/ContentSources';
import SaveToolResult from './SaveToolResult';
import HatchDates from './HatchDates';
import './protocol.css';

export default function Protocol() {
  const { state } = useLocation();
  const [startDate, setStartDate] = useState<string>(
    isIsoDay(state?.startDate) ? state.startDate : todayLocal()
  );
  const [species, setSpecies] = useState<Species>(isSpecies(state?.species) ? state.species : 'chicken');
  const [name, setName] = useState('');
  const [eggs, setEggs] = useState('');
  const plan = speciesPlan(startDate, species);
  const selected = hatchSpecies[species];
  const count = selected.maxDays + 1;
  const pages = Math.ceil(count / 22);
  const pageSize = Math.ceil(count / pages);
  const rows = Array.from({ length: count }, (_, day) => ({ day, date: addDaysIso(startDate, day) }));
  const valid =
    plan &&
    !!eggs &&
    Number.isInteger(Number(eggs)) &&
    Number(eggs) >= 1 &&
    Number(eggs) <= 1000 &&
    startDate >= '1900-01-01' &&
    startDate <= '9999-10-31';
  const heading = name.trim() || 'Kläckningsprotokoll';
  const summary =
    selected.label + ' · ' + eggs + ' ägg · Start ' + startDate + ' · Beräknad kläckning ' + plan?.period;
  return (
    <>
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (!valid) return;
          trackEvent('Public Tool Used', { tool: 'klackningsprotokoll' });
          window.print();
        }}
      >
        <HatchDates species={species} startDate={startDate} onStart={setStartDate} onSpecies={setSpecies} />
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">
            Kullens namn (valfritt)
            <Input
              className="mt-2 h-12 text-base"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={60}
            />
          </label>
          <label className="text-sm font-medium">
            Antal ägg
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              max={1000}
              required
              className="mt-2 h-12 text-base"
              value={eggs}
              onChange={(event) => setEggs(event.target.value)}
            />
          </label>
        </div>
        <div className="bg-primary/5 rounded-xl p-4">
          <h2 className="font-serif text-xl break-words">{heading}</h2>
          <p className="mt-1 text-sm" role="status">
            {plan ? 'Beräknad kläckning ' + plan.period : 'Kontrollera startdagen.'}
          </p>
          <p className="text-sm text-muted-foreground mt-2">
            Dag 0–{selected.maxDays} · {pages === 1 ? 'En A4-sida' : 'Två A4-sidor'} med plats för temperatur,
            fukt, vändning, lysning och anteckningar.
          </p>
        </div>
        <Button type="submit" className="h-auto min-h-11 whitespace-normal">
          <Printer className="size-4 mr-2 shrink-0" /> Skriv ut eller spara som PDF
        </Button>
        <p className="text-sm text-muted-foreground">
          Välj A4 i stående format och stäng av sidhuvud och sidfot. Välj Spara som PDF i utskriftsdialogen om
          du vill ha en fil.
        </p>
      </form>
      {valid && (
        <>
          <SaveToolResult tool="klackningsprotokoll" title={heading} result={summary} />
          {typeof document !== 'undefined' &&
            createPortal(
              <div className="hg-protocol">
                {Array.from({ length: pages }, (_, page) => (
                  <section key={page}>
                    <header>
                      Hönsgården · Kläckningsprotokoll · {page + 1} av {pages}
                    </header>
                    <h2>{heading}</h2>
                    <p>{summary}</p>
                    <table>
                      <thead>
                        <tr>
                          <th>Dag</th>
                          <th>Datum</th>
                          <th>Temp. °C</th>
                          <th>Fukt %</th>
                          <th>Vändning</th>
                          <th>Lysning och anteckningar</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.slice(page * pageSize, (page + 1) * pageSize).map((row) => (
                          <tr key={row.day}>
                            <th>{row.day}</th>
                            <td>{row.date}</td>
                            <td />
                            <td />
                            <td />
                            <td />
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {page === pages - 1 && (
                      <p>Kläckdatum ____________________ Befruktade __________ Kläckta __________</p>
                    )}
                    <footer>
                      Datumen är ungefärliga. Följ anvisningarna för din art och metod. ·
                      honsgarden.se/verktyg
                    </footer>
                  </section>
                ))}
              </div>,
              document.body
            )}
        </>
      )}
      <ContentSources
        className="mt-5"
        sources={[
          {
            href: selected.source,
            publisher: 'Mississippi State University Extension',
            label: 'Ruvningstid per art',
          },
        ]}
      />
    </>
  );
}
