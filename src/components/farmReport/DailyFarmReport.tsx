import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Bird, ChevronDown, ChevronRight, Egg, NotebookText, Package, Wallet, Wheat } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { getUserId } from '@/lib/farmScope';
import { readSellerPages } from '@/lib/readSellerPages';
import { withRequestTimeout } from '@/lib/requestTimeout';
import { buildDailyReport, reportStart, type ReportBooking, type ReportProps, type ReportSale } from './dailyReport';

const icons = { bookings: Package, hatching: Bird, feed: Wheat, eggs: Egg, income: Wallet };
const refresh = { staleTime: 60_000, refetchOnWindowFocus: true, refetchOnMount: 'always', retry: false } as const;

async function verifyAccount(accountId: string) {
  if (!accountId || await getUserId() !== accountId) throw new Error('Byt till rätt konto för att visa äggboden.');
}

// Request projections without names, contact details or messages. Keep the
// existing query prefixes for invalidation, with separate account/date keys.
function readBookings(accountId: string, from: string) {
  return withRequestTimeout(async signal => {
    await verifyAccount(accountId);
    const since = new Date(from + 'T00:00:00').toISOString();
    return readSellerPages<ReportBooking>((first, last) => supabase.from('public_egg_sale_bookings')
      .select('id,seller_user_id,status,payment_status,paid_at,refunded_at,total_price_sek,basket_amount,packs')
      .eq('seller_user_id', accountId)
      .or('status.in.(pending,reserved,confirmed,paid),paid_at.gte.' + since)
      .order('id').range(first, last).abortSignal(signal)
      // The order migration added total_price_sek after the generated types.
      .overrideTypes<ReportBooking[], { merge: false }>());
  });
}

function readDirectSales(accountId: string, from: string, today: string) {
  return withRequestTimeout(async signal => {
    await verifyAccount(accountId);
    return readSellerPages<ReportSale>((first, last) => supabase.from('egg_sales')
      .select('id,user_id,amount,sale_date,paid,source_booking_id')
      .eq('user_id', accountId).eq('paid', true).is('source_booking_id', null)
      .gte('sale_date', from).lte('sale_date', today)
      .order('id').range(first, last).abortSignal(signal));
  });
}

export default function DailyFarmReport(props: ReportProps) {
  const { accountId, today, feedRecords } = props;
  const [expanded, setExpanded] = useState(false);
  const from = reportStart(today);
  const bookings = useQuery({
    ...refresh,
    queryKey: ['agda-pro-bookings', accountId, 'daily-report', today],
    queryFn: () => readBookings(accountId, from),
  });
  const hasPurchases = feedRecords.some(p => p.user_id === accountId && p.date >= from && p.date <= today && p.cost > 0);
  const sales = useQuery({
    ...refresh,
    queryKey: ['egg-sales-journal', accountId, 'daily-report', today],
    queryFn: () => readDirectSales(accountId, from, today),
    enabled: hasPurchases,
  });
  const rows = buildDailyReport(props,
    bookings.isSuccess ? bookings.data : undefined,
    sales.isSuccess && hasPurchases ? sales.data : undefined,
  );
  const failed = bookings.isError || (hasPurchases && sales.isError);
  if (!rows.length && !failed) return null;
  const toggle = () => {
    if (!expanded) {
      if (bookings.isStale && !bookings.isError) void bookings.refetch();
      if (hasPurchases && sales.isStale && !sales.isError) void sales.refetch();
    }
    setExpanded(!expanded);
  };

  return (
    <section data-private-content className="rounded-2xl border border-border bg-card px-4 sm:px-6" aria-labelledby="daily-report-heading">
      <h2 id="daily-report-heading">
        <button type="button" className="flex min-h-14 w-full items-center gap-3 py-3 text-left"
          aria-controls="daily-report-rows" aria-expanded={expanded} onClick={toggle}>
          <NotebookText size={22} aria-hidden="true" className="shrink-0 text-primary" />
          <span className="min-w-0 grow">
            <span className="block font-serif text-lg font-normal tracking-tight">Agdas gårdsrapport</span>
            {!expanded && rows.length > 0 && <span className="block font-sans text-sm font-normal text-muted-foreground">{rows[0].title}</span>}
          </span>
          <ChevronDown size={18} aria-hidden="true" className={expanded ? 'shrink-0 rotate-180' : 'shrink-0'} />
        </button>
      </h2>
      <div id="daily-report-rows" hidden={!expanded}>
        {rows.length > 0 && (
          <ul className="grid gap-x-8 pb-1 md:grid-cols-2" role="list">
            {rows.map(row => {
              const Icon = icons[row.kind];
              return (
                <li key={row.kind} className="min-w-0 border-t border-border">
                  <Link to={row.href} className="group flex items-center gap-3 py-3">
                    <Icon size={18} className="shrink-0 text-primary" aria-hidden="true" />
                    <span className="today-v3__line-copy">
                      <strong className="group-hover:underline">{row.title}</strong>
                      <small>{row.detail}</small>
                    </span>
                    <ChevronRight className="shrink-0 text-muted-foreground" size={16} aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {failed && (
          <div className="flex flex-wrap items-center justify-between border-t border-border py-2 text-sm">
            <span>Det gick inte att läsa alla uppgifter från äggboden.</span>
            <button type="button" className="today-v3__link" onClick={() => {
              if (bookings.isError) void bookings.refetch();
              if (hasPurchases && sales.isError) void sales.refetch();
            }}>Försök igen</button>
          </div>
        )}
      </div>
    </section>
  );
}
