import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';
import { todayInTz } from '@/lib/datetime';
import { buildEggPickupList, type EggPickupBooking, type PickupOrder, type PickupPeriod } from '@/lib/eggPickupList';

const periods: { key: PickupPeriod; label: string; empty: string }[] = [
  { key: 'today', label: 'Idag', empty: 'Inga öppna hämtningar idag.' },
  { key: 'upcoming', label: 'Kommande', empty: 'Inga kommande hämtningar är inbokade.' },
  { key: 'unscheduled', label: 'Utan tid', empty: 'Inga öppna bokningar saknar hämtningstid.' },
  { key: 'overdue', label: 'Tidigare', empty: 'Inga hämtningar från tidigare dagar väntar.' },
];
const stockholm = 'Europe/Stockholm';
const dayFormat = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'short', year: 'numeric', timeZone: stockholm });
const timeFormat = new Intl.DateTimeFormat('sv-SE', { hour: '2-digit', minute: '2-digit', timeZone: stockholm });

function packCount(packs: number | null) {
  return packs === null ? 'Antal saknas' : `${packs} ${packs === 1 ? 'karta' : 'kartor'}`;
}

function PickupRow({ order, period, onOpenBooking }: {
  order: PickupOrder;
  period: PickupPeriod;
  onOpenBooking?: (id: string) => void;
}) {
  const start = order.startsAt ? new Date(order.startsAt) : null;
  const end = order.endsAt ? new Date(order.endsAt) : null;

  return (
    <li className="flex items-start gap-3 border-b py-4 sm:gap-4">
      <div className={`w-20 shrink-0 rounded-md border px-1 py-2 text-center ${period === 'today' ? 'bg-amber-50 text-amber-900 dark:bg-card dark:text-foreground' : 'bg-muted text-foreground'}`}>
        {start ? (
          <time dateTime={order.startsAt!} className="block">
            <span className="block font-serif text-xl tabular-nums leading-tight">{timeFormat.format(start)}</span>
            <span className="block text-xs">{period === 'today' ? 'Idag' : dayFormat.format(start)}</span>
          </time>
        ) : <span className="text-sm">Utan tid</span>}
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="break-words font-serif text-xl leading-tight">{order.customerName}</p>
        {order.pickupPerson && <p className="break-words text-sm font-medium">Hämtas av {order.pickupPerson}</p>}
        <p className="text-sm">{packCount(order.packs)}{order.eggsPerPack !== null && ` · ${order.eggsPerPack} ägg per karta`}</p>
        {(order.slotLabel || end) && <p className="break-words text-xs text-muted-foreground">
          {order.slotLabel}{order.slotLabel && end && ' · '}{end && `Till ${timeFormat.format(end)}${start && dayFormat.format(end) !== dayFormat.format(start) ? ' ' + dayFormat.format(end) : ''}`}
        </p>}
        <p className="flex items-center gap-1 text-xs font-medium">
          {order.packed && <Check size={14} aria-hidden="true" />}
          {order.packed ? 'Packad' : 'Att packa'}
        </p>
        {onOpenBooking && <button type="button" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary underline underline-offset-4" aria-label={`Öppna bokning för ${order.customerName}`} onClick={() => onOpenBooking(order.id)}>
          Öppna bokning <ArrowRight size={14} aria-hidden="true" />
        </button>}
      </div>
    </li>
  );
}

export default function PickupList({ bookings, onOpenBooking }: {
  bookings: readonly EggPickupBooking[];
  onOpenBooking?: (id: string) => void;
}) {
  const [params, setParams] = useSearchParams();
  const [day, setDay] = useState(() => todayInTz(stockholm));
  useEffect(() => {
    const refreshDay = () => setDay(todayInTz(stockholm));
    const timer = window.setInterval(refreshDay, 60000);
    document.addEventListener('visibilitychange', refreshDay);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshDay);
    };
  }, []);
  // Noon UTC lies on the chosen Swedish calendar day in both winter and summer.
  const groups = useMemo(() => buildEggPickupList(bookings, new Date(`${day}T12:00:00Z`)), [bookings, day]);
  const selected = periods.find(period => period.key === params.get('period')) ?? periods[0];
  const group = groups[selected.key];
  const visiblePeriods = periods.filter(period => period.key !== 'overdue' || groups.overdue.orders.length > 0 || selected.key === 'overdue');
  const choosePeriod = (period: PickupPeriod) => {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      if (period === 'today') next.delete('period');
      else next.set('period', period);
      return next;
    }, { replace: true, preventScrollReset: true });
  };

  return (
    <section aria-label="Hämtlista" className="max-w-3xl space-y-4 rounded-xl border bg-card p-4 text-card-foreground sm:p-6">
      <h2 className="font-serif text-3xl">Hämtlista</h2>
      <div role="group" aria-label="Visa hämtningar" className={`grid gap-1 sm:flex sm:flex-wrap ${visiblePeriods.length === 4 ? 'grid-cols-2' : 'grid-cols-3'}`}>
        {visiblePeriods.map(period => (
          <button key={period.key} type="button" aria-pressed={selected.key === period.key}
            onClick={() => choosePeriod(period.key)}
            className={`inline-flex min-h-11 items-center justify-center gap-1 rounded-md border px-1 text-sm sm:px-3 ${selected.key === period.key ? 'bg-foreground text-background' : 'bg-card hover:bg-muted'}`}>
            {period.label} <span className="text-xs tabular-nums">{groups[period.key].orders.length}</span>
          </button>
        ))}
      </div>
      {group.orders.length > 0 ? (
        <>
          <dl className="grid grid-cols-2 rounded-md border">
            <div className="min-w-0 p-3 sm:p-4">
              <dt className="text-sm">Kvar att packa</dt>
              <dd className="mt-1 font-serif text-2xl tabular-nums">{packCount(group.remainingPacks)}</dd>
              {group.remainingBySize.length > 0 && <dd className="mt-1 text-xs text-muted-foreground">
                <ul>{group.remainingBySize.map(size => <li key={size.eggsPerPack ?? 'unknown'}>
                  {packCount(size.packs)} · {size.eggsPerPack === null ? 'okänd storlek' : `${size.eggsPerPack}-pack`}
                </li>)}</ul>
              </dd>}
            </div>
            <div className="min-w-0 border-l bg-muted/50 p-3 sm:p-4">
              <dt className="text-sm">Färdigpackat</dt>
              <dd className="mt-1 font-serif text-2xl tabular-nums">{packCount(group.packedPacks)}</dd>
            </div>
          </dl>
          <ul aria-label="Bokningar att hämta" className="border-t">
            {group.orders.map(order => <PickupRow key={order.id} order={order} period={selected.key} onOpenBooking={onOpenBooking} />)}
          </ul>
        </>
      ) : <p role="status" className="border-t py-4 text-sm text-muted-foreground">{selected.empty}</p>}
    </section>
  );
}
