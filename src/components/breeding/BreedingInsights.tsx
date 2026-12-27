import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import { FarmPanel, Field, controlClass } from '@/components/farm/Fields';
import QueryNotice from '@/components/QueryNotice';
import { hatchSpecies, isSpecies } from '@/lib/hatchSpecies';
import { PairResults } from './PairPreview';
import { dimensions, hatchStats, type Dimension } from './hatchStats';
import { useBreedingBirds, useHatchRows, type BreedingBird } from './useBreedingData';

function caption(bird: BreedingBird) {
  return [bird.name, bird.breed, isSpecies(bird.species) && hatchSpecies[bird.species].label, bird.birth_date].filter(Boolean).join(' · ');
}

function TrialPair() {
  const birds = useBreedingBirds();
  const [roosterId, setRoosterId] = useState('');
  const [henId, setHenId] = useState('');
  if (birds.isError) return <QueryNotice title="Kunde inte hämta stamtavlor" onRetry={() => void birds.refetch()} />;
  if (birds.isPending) return <QueryNotice loading title="Hämtar stamtavlor…" />;

  const adultHens = birds.data.filter(b => b.is_active && b.hen_type === 'hen');
  const species = new Set(adultHens.map(b => b.species));
  const roosters = birds.data.filter(b => b.is_active && b.hen_type === 'rooster' && species.has(b.species));
  const rooster = roosters.find(b => b.id === roosterId);
  const hens = adultHens.filter(b => b.species === rooster?.species);
  const hen = hens.find(b => b.id === henId);
  const parentName = (id?: string | null) => birds.data.find(bird => bird.id === id)?.name || 'Ej länkad';
  if (!roosters.length) return (
    <p className="text-sm">Du behöver en aktiv hane och hona av samma art. <Link className="underline" to="/app/hens">Öppna flocken</Link></p>
  );
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field title="Hane">
          <select className={controlClass} value={roosterId} onChange={e => { setRoosterId(e.target.value); setHenId(''); }}>
            <option value="">Välj hane</option>
            {roosters.map(b => <option key={b.id} value={b.id}>{caption(b)}</option>)}
          </select>
        </Field>
        <Field title="Hona">
          <select className={controlClass} disabled={!rooster} value={henId} onChange={e => setHenId(e.target.value)}>
            <option value="">Välj hona</option>
            {hens.map(b => <option key={b.id} value={b.id}>{caption(b)}</option>)}
          </select>
        </Field>
      </div>
      {rooster && hen && (
        <>
          <PairResults roosterId={roosterId} henIds={[henId]} birds={birds.data} />
          <div className="grid gap-3 sm:grid-cols-2">
            {[rooster, hen].map(bird => (
              <div key={bird.id} className="min-w-0 break-words border-l-2 border-primary/30 pl-3 text-sm">
                <Link to={'/app/hens/' + bird.id} className="font-medium underline underline-offset-2">{bird.name}</Link>
                <p>Mor · {parentName(bird.mother_id)}</p>
                <p>Far · {parentName(bird.father_id)}</p>
              </div>
            ))}
          </div>
        </>
      )}
      <p className="text-sm text-muted-foreground">
        Vi jämför länkade föräldrar i upp till fyra generationer. Ett namn i fritext räcker inte för att identifiera ett djur. Valen sparas inte.
      </p>
    </>
  );
}

const percent = new Intl.NumberFormat('sv-SE', { style: 'percent', maximumFractionDigits: 1 });

function HatchComparison() {
  const rows = useHatchRows();
  const [by, setBy] = useState<Dimension>('breed');
  const [year, setYear] = useState('');
  if (rows.isError) return <QueryNotice title="Kunde inte hämta kläckresultat" onRetry={() => void rows.refetch()} />;
  if (rows.isPending) return <QueryNotice loading title="Hämtar kläckresultat…" />;
  if (!rows.data.length) return (
    <p className="text-sm">Här visas resultat när du <Link className="underline" to="/app/avel?tab=hatching">registrerat din första kläckning</Link>.</p>
  );
  const years = [...new Set(rows.data.map(r => r.set_date.slice(0, 4)))].sort().reverse();
  const selected = year && years.includes(year) ? year : '';
  const stats = hatchStats(rows.data.filter(r => r.set_date.startsWith(selected)), by);
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Field title="Jämför efter">
          <select className={controlClass} value={by} onChange={e => setBy(e.target.value as Dimension)}>
            {Object.entries(dimensions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </Field>
        <Field title="Startår">
          <select className={controlClass} value={selected} onChange={e => setYear(e.target.value)}>
            <option value="">Alla år</option>
            {years.map(value => <option key={value}>{value}</option>)}
          </select>
        </Field>
      </div>
      {!!stats.eggs && (
        <div className="flex flex-wrap items-baseline gap-x-3 rounded-xl bg-primary/5 p-4" role="status">
          <strong className="font-serif text-3xl tabular-nums">{percent.format(stats.chicks / stats.eggs)}</strong>
          <span className="text-sm">{stats.chicks} av {stats.eggs} insatta ägg kläcktes · {stats.batches} {stats.batches === 1 ? 'kull' : 'kullar'}</span>
        </div>
      )}
      <div className="divide-y">
        {stats.groups.map(group => (
          <details key={by + '-' + selected + '-' + group.key} className="group py-3">
            <summary className="cursor-pointer list-none rounded-lg px-1 focus-visible:ring-2 focus-visible:ring-ring">
              <span className="flex items-center gap-2 text-sm font-medium">
                <span className="min-w-0 flex-1 break-words">{group.label}</span>
                <span className="tabular-nums">{percent.format(group.chicks / group.eggs)}</span>
                <ChevronDown className="h-4 w-4 shrink-0 group-open:rotate-180" aria-hidden="true" />
              </span>
              <span className="my-2 block h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                <span className="block h-full rounded-full bg-primary" style={{ width: (100 * group.chicks / group.eggs) + '%' }} />
              </span>
              <span className="text-xs text-muted-foreground">{group.chicks} av {group.eggs} ägg · {group.rows.length === 1 ? 'Endast en kull' : group.rows.length + ' kullar'}</span>
            </summary>
            <ul className="mt-2 space-y-2 rounded-xl bg-muted/40 p-3 text-sm">
              {group.rows.map(row => (
                <li key={row.id} className="flex items-center gap-2">
                  <div className="min-w-0 flex-1 break-words">
                    <p>{row.name}</p>
                    <time className="text-xs text-muted-foreground">{row.set_date}</time>
                  </div>
                  <span className="tabular-nums">{row.eggs_hatched} av {row.eggs_set}</span>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
      {(stats.missing > 0 || stats.invalid > 0) && (
        <p className="text-sm text-muted-foreground">
          Utanför jämförelsen · {stats.missing} utan resultat · {stats.invalid} med orimliga antal
        </p>
      )}
      <p className="text-xs text-muted-foreground">Andelen räknas på alla insatta ägg i kullar med registrerat resultat. Enstaka kullar ger ett osäkert jämförelseunderlag.</p>
    </>
  );
}

export default function BreedingInsights() {
  return (
    <div className="space-y-4">
      <FarmPanel title="Provparning"><TrialPair /></FarmPanel>
      <FarmPanel title="Kläckningsresultat"><HatchComparison /></FarmPanel>
    </div>
  );
}
