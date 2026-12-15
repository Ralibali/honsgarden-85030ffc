import { useEggFeedCost } from '@/hooks/useEggFeedCost';
import { eggPriceAfterFeed, formatFeedPrice, MAX_EGG_LOG_AGE_DAYS, MAX_FEED_COST_AGE_DAYS, type EggFeedCostEstimate } from '@/lib/eggFeedMargin';
import { MIN_EGGS_FOR_COST } from '@/lib/feedForecast';
import { Button } from '@/components/ui/button';

type PriceProps = {
  price: number | string | null | undefined;
  packSize: number | string | null | undefined;
};
type Evidence = ReturnType<typeof useEggFeedCost>;

export function EggFeedPriceMetrics({ price, packSize, estimate, label }: PriceProps & {
  estimate: EggFeedCostEstimate | null;
  label: string;
}) {
  const amounts = eggPriceAfterFeed(price, packSize, estimate);
  const metrics = [
    ['Pris per ägg', amounts?.pricePerEgg],
    ['Uppskattat foder / karta', amounts?.feedPerPack],
    ['Kvar efter foder / karta', amounts?.remainingPerPack],
  ] as const;
  return <div>
    <dl aria-label={label} className="grid divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
      {metrics.map(([name, value]) => <div key={name} className="flex min-w-0 items-baseline justify-between gap-3 px-3 py-3 sm:block">
        <dt className="text-xs leading-relaxed text-muted-foreground">{name}</dt>
        <dd className={`shrink-0 font-serif text-xl tabular-nums sm:mt-1 ${value != null && value < 0 ? 'text-destructive' : ''}`}>{value == null ? '—' : formatFeedPrice(value)}</dd>
      </div>)}
    </dl>
    {!amounts && <p className="px-3 pb-3 text-xs text-muted-foreground">Ange ett giltigt pris och antal ägg per karta för beräkningen.</p>}
    {amounts?.remainingPerPack != null && amounts.remainingPerPack < 0 && <p className="px-3 pb-3 text-xs text-destructive">Priset täcker inte den uppskattade foderkostnaden.</p>}
  </div>;
}

function missingBasis(estimate: EggFeedCostEstimate | null) {
  if (!estimate || estimate.status === 'ready') return 'Registrera foderkostnad och värpta ägg för att få ett underlag.';
  switch (estimate.reason) {
    case 'missing_cost': return 'Foderkostnad saknas. Registrera priset på foderinköpen innan kostnaden kan uppskattas.';
    case 'invalid_data': return 'Underlaget innehåller ogiltiga kostnader, datum eller äggantal. Kontrollera registreringarna.';
    case 'too_few_eggs': return `Minst ${MIN_EGGS_FOR_COST} registrerade ägg sedan första prissatta foderinköpet behövs.`;
    case 'stale_feed': return `Foderunderlaget är inaktuellt${estimate.lastDate ? ` (senaste prissatta inköp ${estimate.lastDate})` : ''}. Kontrollera inköpen. Gränsen för prisstödet är ${MAX_FEED_COST_AGE_DAYS} dagar, eller en inaktuell foderprognos.`;
    case 'stale_eggs': return `Äggunderlaget är inaktuellt${estimate.lastDate ? ` (senaste registrering ${estimate.lastDate})` : ''}. Registrera ägg för de senaste ${MAX_EGG_LOG_AGE_DAYS} dagarna.`;
  }
}

export function EggFeedCostSupport({ price, packSize, evidence }: PriceProps & { evidence: Evidence }) {
  const estimate = evidence.status === 'ready' ? evidence.estimate : null;
  const ready = estimate?.status === 'ready';
  return <section aria-label="Prisstöd för grundpris" className="overflow-hidden rounded-xl border bg-card">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-amber-50 px-3 py-2.5 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
      <h3 className="font-medium text-sm">Kvar efter foder</h3>
      <span className="text-xs">{evidence.status === 'loading' ? 'Hämtar underlag…' : ready ? 'Uppskattning' : 'Underlag saknas'}</span>
    </div>
    <EggFeedPriceMetrics price={price} packSize={packSize} estimate={estimate} label="Grundprisets beräkning" />
    <div className={`space-y-2 border-t px-3 py-3 text-xs leading-relaxed ${ready ? 'bg-sky-50/70 dark:bg-sky-950/20' : 'bg-rose-50/70 dark:bg-rose-950/20'}`}>
      {evidence.status === 'loading' ? <p role="status">Hämtar foderinköp och äggregistreringar…</p>
        : evidence.status === 'error' ? <div role="alert" className="space-y-2"><p>Foderunderlaget kunde inte hämtas. Ingen foderkostnad eller summa kvar efter foder visas.</p><Button type="button" size="sm" variant="outline" onClick={evidence.retry}>Försök igen</Button></div>
          : evidence.status === 'unavailable' ? <p>Logga in på säljsidans konto för att se foderunderlaget.</p>
            : ready ? <>
              <p><strong>Beräkningsperiod: {estimate.from}–{estimate.through}</strong></p>
              <p>{formatFeedPrice(estimate.feedCost)} registrerat foder och tillskott / {estimate.eggs.toLocaleString('sv-SE')} ägg = {formatFeedPrice(estimate.costPerEgg)} per ägg.</p>
              <p>{estimate.basis === 'between_purchases'
                ? `Tidigare inköp fördelas på äggen fram till inköpet ${estimate.latestPurchase}.`
                : 'Alla inköp sedan periodens början ingår. Foder som finns kvar kan därför göra uppskattningen högre.'}</p>
              <p>Ägg finns registrerade på {estimate.loggedDays} av {estimate.periodDays} dagar.{estimate.loggedDays < estimate.periodDays ? ' Dagar utan registrering är okända. Saknade ägg kan göra kostnaden per ägg högre.' : ''}</p>
            </> : <p>{missingBasis(estimate)}</p>}
      {evidence.status === 'ready' && !ready && <div className="flex flex-wrap gap-4"><a href="/app/feed" className="font-medium underline underline-offset-2">Gå till foder</a><a href="/app/eggs" className="font-medium underline underline-offset-2">Gå till äggboken</a></div>}
    </div>
    <p className="border-t px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">Uppskattning för gårdens registrerade inköp och ägg, utan uppmätt förbrukning per karta. Förpackning, arbete och andra kostnader ingår inte.</p>
  </section>;
}

export default function EggFeedPriceSupport(props: PriceProps & { listingOwner?: string }) {
  const evidence = useEggFeedCost(props.listingOwner);
  return <EggFeedCostSupport price={props.price} packSize={props.packSize} evidence={evidence} />;
}
