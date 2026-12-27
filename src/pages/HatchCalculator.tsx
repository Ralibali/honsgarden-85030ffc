import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Printer } from 'lucide-react';
import PublicToolPage from '@/components/tools/PublicToolPage';
import SaveToolResult from '@/components/tools/SaveToolResult';
import HatchDates from '@/components/tools/HatchDates';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import ContentSources from '@/components/content/ContentSources';
import { formatSvDate } from '@/lib/tools/hatchCalculator';
import { speciesPlan } from '@/lib/tools/hatchResults';
import { trackEvent } from '@/lib/analytics';
import { hatchSpecies, speciesKeys, type Species } from '@/lib/hatchSpecies';
import { todayLocal } from '@/lib/datetime';
import { daysBetweenIso } from '@/lib/isoDay';
import { hatchTools } from '@/data/hatchTools.mjs';

const meta = hatchTools.klackningskalkylator;
const faqs = [
  {
    q: 'Hur länge ruvar en höna på äggen?',
    a: 'Hönsägg brukar kläckas efter ungefär 21 dygn. Start den 1 april ger en beräknad kläckdag den 22 april. Datumet är ett riktvärde.',
  },
  {
    q: 'När ska man lysa hönsägg?',
    a: 'Dag 7 och 14 visas som planeringspåminnelser. Följ anvisningarna för din metod. Markera en osäker observation som osäker så att den går att följa upp.',
  },
  {
    q: 'Varför visas ibland ett intervall?',
    a: 'Ruvningstiden varierar mellan arter och kan även variera inom en art. Både första och sista datumet är uppskattningar. Använd aldrig ett datum ensamt som grund för att kassera ägg.',
  },
];

export default function HatchCalculator() {
  const [startDate, setStartDate] = useState(todayLocal);
  const [species, setSpecies] = useState<Species>('chicken');
  const [submitted, setSubmitted] = useState(false);
  const selected = hatchSpecies[species];
  const plan = submitted ? speciesPlan(startDate, species) : null;
  const left = plan && daysBetweenIso(todayLocal(), plan.first);
  const range = plan && plan.first !== plan.last;
  const printState = { startDate, species };
  return (
    <PublicToolPage
      tool="klackningskalkylator"
      title={meta.title + ' | Hönsgården'}
      description={meta.description}
      path="/verktyg/klackningskalkylator"
      eyebrow="Gratis verktyg"
      h1={meta.h1}
      intro={meta.description}
      faqs={faqs}
      related={['klackningsprotokoll', 'klackningsprocent', 'kyckling-vecka-for-vecka'].map((key) => ({
        href: '/verktyg/' + key,
        label: hatchTools[key].h1,
        description: hatchTools[key].description,
      }))}
    >
      <Card className="rounded-2xl p-5 sm:p-8">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSubmitted(true);
            trackEvent('Public Tool Used', { tool: 'klackningskalkylator' });
          }}
          className="grid gap-4"
        >
          <HatchDates
            {...printState}
            onStart={(date) => {
              setStartDate(date);
              setSubmitted(false);
            }}
            onSpecies={(value) => {
              setSpecies(value);
              setSubmitted(false);
            }}
          />
          <Button type="submit" className="h-12 sm:justify-self-start rounded-xl gap-2">
            <CalendarDays className="size-4" /> Räkna ut tidplan
          </Button>
        </form>

        {plan && (
          <div className="mt-8 space-y-6">
            <div className="rounded-2xl bg-primary/5 border border-primary/15 p-5 text-center" role="status">
              <p className="text-sm text-muted-foreground">{selected.label} · Beräknad kläckning</p>
              <p className="font-serif text-2xl sm:text-3xl mt-1">{plan.period}</p>
              {!range && left !== null && (
                <p className="text-sm mt-1">
                  {left === 0
                    ? 'I dag'
                    : left === 1
                    ? 'I morgon'
                    : left === -1
                    ? 'I går'
                    : left > 0
                    ? 'Om ' + left + ' dagar'
                    : 'För ' + -left + ' dagar sedan'}
                </p>
              )}
            </div>
            {species === 'chicken' ? (
              <ol className="border-l-2 border-border ml-3">
                {plan.milestones.map((m) => (
                  <li key={m.day} className="relative pl-6 pb-6 last:pb-0">
                    <span
                      className="absolute -left-[9px] top-1 size-4 rounded-full border-2 border-primary bg-card"
                      aria-hidden
                    />
                    <p className="text-xs text-muted-foreground">
                      Dag {m.day} · {formatSvDate(m.date)}
                    </p>
                    <p className="font-medium mt-0.5">{m.label}</p>
                    <p className="text-sm text-muted-foreground leading-relaxed mt-1">{m.description}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <p>
                Ruvningen börjar {startDate}, dag 0. Följ artspecifika anvisningar för skötseln. Datumen är
                ungefärliga.
              </p>
            )}
            <div className="flex flex-wrap items-end gap-3">
              <SaveToolResult
                tool="klackningskalkylator"
                title={meta.h1}
                {...printState}
                result={selected.label + ' · Start ' + startDate + ' · Beräknad kläckning ' + plan.period}
              />
              <Button asChild variant="outline">
                <Link to="/verktyg/klackningsprotokoll" state={printState}>
                  <Printer className="size-4 mr-2" /> Skapa protokoll
                </Link>
              </Button>
            </div>
          </div>
        )}
      </Card>
      <h2 className="font-serif text-2xl mt-8 mb-2">Ungefärlig ruvningstid per art</h2>
      <dl className="divide-y">
        {speciesKeys.map((key) => {
          const { label, minDays, maxDays } = hatchSpecies[key];
          return (
            <div key={key} className="flex justify-between gap-3 py-2">
              <dt>{label}</dt>
              <dd>{minDays === maxDays ? minDays : minDays + '–' + maxDays} dygn</dd>
            </div>
          );
        })}
      </dl>
      <ContentSources
        className="mt-6"
        sources={[
          {
            href: selected.source,
            publisher: 'Mississippi State University Extension',
            label: 'Ruvningstid per art',
          },
          {
            href: 'https://extension.umd.edu/sites/default/files/publications/HatchingEggsAtHome_FS-1114_ada.pdf',
            publisher: 'University of Maryland Extension',
            label: 'Ruvning av hönsägg',
          },
        ]}
      />
    </PublicToolPage>
  );
}
