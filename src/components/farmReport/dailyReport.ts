import { buildDashboardWeek } from '@/lib/dashboardSummary';
import { localCalendarDate } from '@/lib/datetime';
import { formatSellerKr, isOpenSellerBooking, type SellerBooking } from '@/lib/eggSalesSeller';
import type { FeedForecast } from '@/lib/feedForecast';
import { hatchTimeline } from '@/lib/hatchTimeline';
import { addDaysIso, isIsoDay, mondayOfWeekIso } from '@/lib/isoDay';
import type { Tables } from '@/integrations/supabase/types';

export type ReportBooking = Pick<SellerBooking,
  'id' | 'seller_user_id' | 'status' | 'payment_status' | 'paid_at' | 'refunded_at' | 'total_price_sek' | 'basket_amount' | 'packs'>;
export type ReportSale = Pick<Tables<'egg_sales'>, 'id' | 'user_id' | 'amount' | 'sale_date' | 'paid' | 'source_booking_id'>;
type Purchase = Pick<Tables<'feed_records'>, 'date' | 'user_id' | 'cost'>;
type Batch = Pick<Tables<'hatchings'>, 'start_date' | 'expected_hatch_date' | 'status' | 'egg_count' | 'outcome_date'> & { species?: string | null };
type Egg = { date: string; count: number };

export interface ReportProps {
  accountId: string;
  today: string;
  eggs: Egg[];
  hatchings: Batch[];
  feedRecords: Purchase[];
  forecast?: Pick<FeedForecast, 'confidence' | 'daysLeft' | 'stale' | 'runOutDate'>;
}

export interface ReportLine {
  kind: 'bookings' | 'hatching' | 'feed' | 'eggs' | 'income';
  title: string;
  detail: string;
  href: string;
}

const dayLabel = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const shortDate = (iso: string) => dayLabel.format(new Date(iso + 'T12:00Z')).replace(/\.$/, '');
const percent = (ratio: number) => ratio > 0 && ratio < 0.001 ? 'under 0,1 %'
  : (ratio * 100).toLocaleString('sv-SE', { maximumFractionDigits: 1 }) + ' %';

// Compare whole, closed Monday–Sunday periods. A logged zero counts as a day.
function laying(eggs: Egg[], today: string): ReportLine | null {
  const monday = mondayOfWeekIso(today)!;
  const sunday = addDaysIso(monday, -1)!;
  const from = addDaysIso(monday, -14)!;
  const closedWeeks = eggs.filter(row => row.date >= from && row.date <= sunday);
  const last = buildDashboardWeek(closedWeeks, sunday);
  if (!last.loggedDays) return null;
  const prior = buildDashboardWeek(closedWeeks, addDaysIso(sunday, -7)!);
  const title = last.total + ' ägg loggade förra veckan';
  const period = shortDate(last.days[0].date) + '–' + shortDate(sunday);
  const href = '/app/statistics';
  if (last.loggedDays < 7 || prior.loggedDays < 7) {
    return {
      kind: 'eggs', href, title,
      detail: period + ' · ' + last.loggedDays + ' av 7 dagar loggade, ' + prior.loggedDays + ' av 7 veckan före.',
    };
  }
  const difference = last.total - prior.total;
  const trend = !difference ? 'Lika många som veckan före.'
    : !prior.total ? 'Veckan före loggade du 0 ägg.'
    : percent(Math.abs(difference) / prior.total) + (difference > 0 ? ' fler' : ' färre') + ' än veckan före (' + prior.total + ' ägg).';
  return { kind: 'eggs', href, title, detail: period + ' · ' + trend };
}

function nextHatch(batches: Batch[], today: string): ReportLine | null {
  const upcoming = batches.flatMap(batch => {
    if (batch.status !== 'incubating' || batch.outcome_date) return [];
    const plan = hatchTimeline(batch, today);
    return plan && plan.elapsed >= 0 && plan.elapsed <= plan.lastDay ? [{ batch, plan }] : [];
  }).sort((a, b) => a.plan.first.localeCompare(b.plan.first));
  if (!upcoming.length) return null;
  const { batch, plan } = upcoming[0];
  const days = plan.duration - plan.elapsed;
  const when = days <= 0 ? 'idag' : days === 1 ? 'i morgon' : 'om ' + days + ' dagar';
  const title = plan.first === plan.end ? 'Kläckning väntas ' + when
    : days <= 0 ? 'Kläckningen kan vara på gång' : 'Kläckning väntas tidigast ' + when;
  return {
    kind: 'hatching', title, href: '/app/avel?tab=hatching',
    detail: plan.descriptor.label + ' · ' + batch.egg_count + ' ägg · ' + plan.dates,
  };
}

function feedLine(feed: ReportProps['forecast']): ReportLine | null {
  if (!feed || feed.stale || feed.confidence === 'none' || feed.daysLeft == null || !isIsoDay(feed.runOutDate)) return null;
  const title = feed.daysLeft <= 0 ? 'Fodret kan vara slut'
    : 'Fodret räcker cirka ' + feed.daysLeft + (feed.daysLeft === 1 ? ' dag' : ' dagar') + ' till';
  const detail = feed.daysLeft <= 0 ? 'Kontrollera lagret och uppdatera mängden.'
    : 'Beräknat till ' + shortDate(feed.runOutDate) + (feed.confidence === 'low' ? ' · Osäker prognos från två inköpsdagar.' : '.');
  return { kind: 'feed', title, detail, href: '/app/feed' };
}

function toPack(bookings: ReportBooking[]): ReportLine | null {
  const fresh = bookings.filter(b => ['reserved', 'pending'].includes(b.status)).length;
  const ready = bookings.filter(b => ['confirmed', 'paid'].includes(b.status));
  if (!fresh && !ready.length) return null;
  const packs = ready.reduce((sum, b) => sum + b.packs, 0);
  const count = (n: number) => n + (n === 1 ? ' bokning' : ' bokningar');
  const confirm = count(fresh) + ' att bekräfta';
  return {
    kind: 'bookings', href: '/app/egg-sales',
    title: ready.length ? count(ready.length) + ' att förbereda' : confirm,
    detail: ready.length ? packs + (packs === 1 ? ' karta' : ' kartor') + ' att packa' + (fresh ? ' · ' + confirm : '')
      : 'Se förfrågningarna i Agdas äggbod.',
  };
}

export const reportStart = (today: string) => addDaysIso(today, -29)!;

// Compare the same account on both sides. A farm member may see shared feed
// purchases, but must never read another seller's income. Sum öre, not floats.
function coverage(
  { today, accountId, feedRecords }: ReportProps,
  bookings: ReportBooking[],
  sales: ReportSale[],
  zone: string,
): ReportLine | null {
  const from = reportStart(today);
  const inPeriod = (day: string) => day >= from && day <= today && isIsoDay(day);
  const money = (kr: number | null | undefined) => kr == null || !Number.isFinite(kr) || kr < 0 ? NaN : Math.round(kr * 100);
  const spent = feedRecords.filter(p => p.user_id === accountId && inPeriod(p.date))
    .reduce((sum, p) => sum + money(p.cost), 0);
  if (!Number.isSafeInteger(spent) || spent <= 0) return null;
  // Journal rows linked to a booking are mirrored on pickup. Count only the
  // booking, using its saved price and payment date, never today's list price.
  let income = sales.filter(s => s.user_id === accountId && s.paid && !s.source_booking_id && inPeriod(s.sale_date))
    .reduce((sum, s) => sum + money(s.amount), 0);
  for (const booking of bookings) {
    if (booking.payment_status !== 'paid') continue;
    if (!booking.paid_at || !Number.isFinite(Date.parse(booking.paid_at))) return null;
    if (inPeriod(localCalendarDate(booking.paid_at, zone))) income += money(booking.total_price_sek ?? booking.basket_amount);
  }
  if (!Number.isSafeInteger(income) || income <= 0) return null;
  return {
    kind: 'income', href: '/app/egg-sales?tab=sales',
    title: 'Äggintäkterna motsvarar ' + percent(income / spent) + ' av dina foderköp',
    detail: 'Senaste 30 dagarna · ' + formatSellerKr(income / 100) + ' i betald äggförsäljning och ' + formatSellerKr(spent / 100) + ' i foder på ditt konto.',
  };
}

export function buildDailyReport(
  props: ReportProps, bookings?: ReportBooking[], sales?: ReportSale[],
  zone = Intl.DateTimeFormat().resolvedOptions().timeZone,
): ReportLine[] {
  if (!isIsoDay(props.today) || !props.accountId) return [];
  const ownBookings = bookings?.filter(b => b.seller_user_id === props.accountId && !b.refunded_at && isOpenSellerBooking(b));
  const rows = [
    ownBookings && toPack(ownBookings),
    nextHatch(props.hatchings, props.today),
    feedLine(props.forecast),
    laying(props.eggs, props.today),
    ownBookings && sales && coverage(props, ownBookings, sales, zone),
  ];
  return rows.filter((row): row is ReportLine => Boolean(row));
}
