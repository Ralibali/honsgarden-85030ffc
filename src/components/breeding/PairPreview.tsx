import { AlertTriangle, GitBranch, Info } from 'lucide-react';
import QueryNotice from '@/components/QueryNotice';
import { checkKinship, type Kinship } from './kinship';
import { useBreedingBirds, type BreedingBird } from './useBreedingData';

type Pair = { roosterId: string; henIds: string[] };

function compare(birds: BreedingBird[], rooster?: BreedingBird, hen?: BreedingBird): Kinship {
  if (!rooster?.is_active || !hen?.is_active || rooster.hen_type !== 'rooster' || hen.hen_type !== 'hen') {
    return { kind: 'invalid', title: 'Kontrollera valet', detail: 'Välj två aktiva vuxna djur.', incomplete: true };
  }
  if (rooster.species !== hen.species) {
    return { kind: 'invalid', title: 'Olika arter', detail: 'Välj två djur av samma art.', incomplete: true };
  }
  return checkKinship(birds, rooster.id, hen.id);
}

export function PairResults({ roosterId, henIds, birds }: Pair & { birds: BreedingBird[] }) {
  const rooster = birds.find(b => b.id === roosterId);
  return (
    <div role="status" aria-live="polite" className="max-h-72 space-y-2 overflow-auto">
      {henIds.map(id => {
        const hen = birds.find(b => b.id === id);
        const result = compare(birds, rooster, hen);
        const alert = result.kind === 'related' || result.kind === 'invalid';
        const Icon = alert ? AlertTriangle : result.kind === 'unknown' ? Info : GitBranch;
        return (
          <div key={id} className={'flex gap-2 rounded-xl border p-3 text-sm ' + (alert ? 'border-warning/50 bg-warning/10' : 'bg-muted/40')}>
            <Icon aria-hidden="true" size={17} className="mt-0.5 shrink-0" />
            <div className="min-w-0 break-words">
              {henIds.length > 1 && <p className="text-xs text-muted-foreground">{hen?.name}</p>}
              <strong>{result.title}</strong>
              <p className="mt-1 leading-snug">{result.detail}</p>
              {result.kind === 'related' && <p className="mt-1 font-medium">Pröva en annan kombination.</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function PairPreview({ roosterId, henIds }: Pair) {
  const selected = Boolean(roosterId && henIds.length);
  const birds = useBreedingBirds(selected);
  if (!selected) return null;
  if (birds.isError) return <QueryNotice title="Släktskapet kunde inte kontrolleras" onRetry={() => void birds.refetch()} />;
  if (birds.isPending) return <p role="status" className="text-sm">Kontrollerar släktskap…</p>;
  return <PairResults roosterId={roosterId} henIds={henIds} birds={birds.data} />;
}
