import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import SaveToolResult from '@/components/tools/SaveToolResult';
import ContentSources from '@/components/content/ContentSources';
import { hatchRates, chickCost } from '@/lib/tools/hatchResults';
import { trackEvent } from '@/lib/analytics';
import { hatchTools } from '@/data/hatchTools.mjs';

const expenses = ['Ägg eller kycklingar', 'Foder', 'El och värme', 'Strö', 'Övriga utgifter'];
const panels = {
  klackningsprocent: {
    labels: ['Insatta ägg', 'Befruktade ägg', 'Kläckta kycklingar'],
    note: 'Fyll i minst ett av de två sista fälten. Lämna antalet befruktade ägg tomt om du är osäker. Noll betyder att du vet att inga var befruktade.',
    error:
      'Ange antal insatta ägg och minst ett resultat. Kontrollera att kläckta ≤ befruktade ≤ insatta ägg. Använd hela tal.',
  },
  'kostnad-per-kyckling': {
    labels: ['Antal uppfödda kycklingar', ...expenses.map((label) => label + ' (kr)')],
    note: 'Ange hela kullens kostnader för samma period. Lämna utgifter som inte gäller dig tomma. Om en post saknas helt kan summan bli för låg.',
    error:
      'Fyll i minst en kostnad och ett positivt heltal för antalet kycklingar. Belopp anges i kronor med högst två decimaler.',
  },
};

const kr = new Intl.NumberFormat('sv-SE', { style: 'currency', currency: 'SEK' });
const percent = new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 1 });
function percentages(values: string[]) {
  const rates = hatchRates(values[0], values[1], values[2]);
  if (!rates) return null;
  const format = (n: number | null) => (n === null ? 'Saknar underlag' : percent.format(n) + ' %');
  return [
    ['Kläckta av alla insatta', format(rates.hatchRate)],
    ['Befruktade av alla insatta', format(rates.fertility)],
    ['Kläckta av befruktade', format(rates.fertileHatchRate)],
  ];
}
function costs(values: string[]) {
  const cost = chickCost(values[0], values.slice(1));
  if (!cost) return null;
  return [
    ['Per kyckling', kr.format(cost.perChick)],
    ['Hela kullen', kr.format(cost.total)],
  ];
}

export default function HatchMetrics({ tool }: { tool: keyof typeof panels }) {
  const { labels, note, error } = panels[tool];
  const [values, setValues] = useState<string[]>(() => labels.map(() => ''));
  const [submitted, setSubmitted] = useState(false);
  const isRates = tool === 'klackningsprocent';
  const results = isRates ? percentages(values) : costs(values);
  const summary = labels
    .map((label, index) => (values[index] ? label + ' ' + values[index] : ''))
    .filter(Boolean);
  return (
    <>
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          setSubmitted(true);
          if (results) trackEvent('Public Tool Used', { tool });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {labels.map((label, index) => (
            <label key={label} className="text-sm font-medium">
              {label}
              <Input
                value={values[index]}
                inputMode={!index || isRates ? 'numeric' : 'decimal'}
                className="mt-1.5 h-12 text-base"
                required={index === 0}
                maxLength={isRates || !index ? 6 : 11}
                onChange={(event) => {
                  const value = event.target.value;
                  setValues((old) => old.map((entry, i) => (i === index ? value : entry)));
                  setSubmitted(false);
                }}
              />
            </label>
          ))}
        </div>
        <p className="text-muted-foreground text-sm leading-relaxed">{note}</p>
        <Button type="submit" className="h-11">
          Räkna ut
        </Button>
        {submitted && !results && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}
      </form>
      {submitted && results && (
        <div className="mt-6">
          <dl className="divide-y bg-primary/5 rounded-xl px-4" aria-live="polite">
            {results.map(([label, amount]) => (
              <div key={label} className="py-4 gap-1 flex justify-between flex-wrap">
                <dt>{label}</dt>
                <dd className="font-semibold tabular-nums">{amount}</dd>
              </div>
            ))}
          </dl>
          <SaveToolResult
            tool={tool}
            title={hatchTools[tool].h1}
            result={[summary.join(' · '), ...results.map((pair) => pair.join(' '))].join('\n')}
          />
        </div>
      )}
      <div className="border-t pt-5 mt-6 text-sm leading-relaxed">
        <h2 className="font-serif text-xl mb-2">
          {isRates ? 'Varför blir det tre procentsatser?' : 'Räkneexempel för en kull'}
        </h2>
        {isRates ? (
          <p>
            Av 12 insatta ägg var 10 befruktade och 8 kläcktes. Då kläcktes 66,7 % av alla ägg.
            Befruktningsgraden var 83,3 %. Räknat enbart på de 10 befruktade äggen blev kläckningsgraden 80 %.
          </p>
        ) : (
          <p>
            Ägg för 300 kr, foder för 150 kr och el för 75 kr ger totalt 525 kr. För sju uppfödda kycklingar
            blir det 75 kr per individ. Fördela gärna kostnaden för utrustning på flera kullar.
          </p>
        )}
      </div>
      {isRates && (
        <ContentSources
          className="mt-5"
          sources={[
            {
              publisher: 'Mississippi State University Extension',
              label: 'Befruktning och kläckningsgrad',
              href: 'https://www.extension.msstate.edu/publications/the-only-good-broiler-breeder-egg-fertilized-egg',
            },
          ]}
        />
      )}
    </>
  );
}
