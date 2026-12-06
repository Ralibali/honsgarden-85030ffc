import type { Tables } from '@/integrations/supabase/types';
import { localCalendarDate } from '@/lib/datetime';
import { canChangeEggPickup } from '@/lib/eggOrderStatus';

type BookingRow = Tables<'public_egg_sale_bookings'>;
type Slot = Partial<Pick<Tables<'egg_sale_pickup_slots'>, 'starts_at' | 'ends_at' | 'label'>>;

export type EggPickupBooking = Pick<BookingRow, 'id'> & Partial<Pick<BookingRow,
  | 'customer_name' | 'pickup_person_name' | 'status' | 'payment_status' | 'packs' | 'basket_eggs'
  | 'packed_at' | 'picked_up_at' | 'cancelled_at' | 'refunded_at' | 'no_show_at' | 'created_at'
>> & {
  eggs_per_pack_snapshot?: number | null;
  egg_sale_pickup_slots?: Slot | null;
};

export type PickupPeriod = 'today' | 'upcoming' | 'unscheduled' | 'overdue';

export interface PickupOrder {
  id: string;
  customerName: string;
  pickupPerson: string | null;
  startsAt: string | null;
  endsAt: string | null;
  slotLabel: string | null;
  packs: number | null;
  eggsPerPack: number | null;
  packed: boolean;
  status: string;
}

export interface PickupGroup {
  orders: PickupOrder[];
  packedPacks: number | null;
  remainingPacks: number | null;
  remainingBySize: Array<{ eggsPerPack: number | null; packs: number | null }>;
}

const STOCKHOLM = 'Europe/Stockholm';

function positiveCount(value?: number | null): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : null;
}

function validTimestamp(value?: string | null): string | null {
  return value && Number.isFinite(Date.parse(value)) ? value : null;
}

function pickupPeriod(startsAt: string | null, today: string): PickupPeriod {
  if (!startsAt) return 'unscheduled';
  const date = localCalendarDate(startsAt, STOCKHOLM);
  if (date === today) return 'today';
  return date < today ? 'overdue' : 'upcoming';
}

function emptyGroup(): PickupGroup {
  return { orders: [], remainingPacks: 0, packedPacks: 0, remainingBySize: [] };
}

function addPacks(total: number | null, packs: number | null): number | null {
  return total !== null && packs !== null ? total + packs : null;
}

function summarizeRemainingBySize(orders: PickupOrder[]): PickupGroup['remainingBySize'] {
  const totals = new Map<number | null, number | null>();
  for (const { packed, packs, eggsPerPack } of orders) {
    if (packed) continue;
    const previous = totals.get(eggsPerPack);
    totals.set(eggsPerPack, addPacks(previous === undefined ? 0 : previous, packs));
  }
  return Array.from(totals, ([eggsPerPack, packs]) => ({ eggsPerPack, packs }))
    .sort((a, b) => (a.eggsPerPack ?? Infinity) - (b.eggsPerPack ?? Infinity));
}

/** A missing slot stays unscheduled. Only times attached to this booking belong on its pickup list. */
export function buildEggPickupList(bookings: readonly EggPickupBooking[], now = new Date()): Record<PickupPeriod, PickupGroup> {
  const today = localCalendarDate(now, STOCKHOLM);
  const groups = { today: emptyGroup(), upcoming: emptyGroup(), unscheduled: emptyGroup(), overdue: emptyGroup() };
  const sortTimes = new Map<string, number>();

  for (const booking of bookings) {
    if (!canChangeEggPickup(booking) || booking.payment_status === 'refunded' || booking.refunded_at || booking.no_show_at) continue;

    const slot = booking.egg_sale_pickup_slots;
    const startsAt = validTimestamp(slot?.starts_at);
    const endsAt = startsAt ? validTimestamp(slot?.ends_at) : null;
    const packs = positiveCount(booking.packs);
    const basketEggs = positiveCount(booking.basket_eggs);
    const eggsPerPack = positiveCount(booking.eggs_per_pack_snapshot) ?? (basketEggs && packs ? positiveCount(basketEggs / packs) : null);
    const packed = booking.status === 'packed' || Boolean(booking.packed_at);
    const group = groups[pickupPeriod(startsAt, today)];
    group.orders.push({
      id: booking.id,
      customerName: booking.customer_name?.trim() || 'Namn saknas',
      pickupPerson: booking.pickup_person_name?.trim() || null,
      startsAt,
      endsAt,
      slotLabel: slot?.label?.trim() || null,
      packs,
      eggsPerPack,
      packed,
      status: booking.status || 'reserved',
    });

    const totalKey = packed ? 'packedPacks' : 'remainingPacks';
    group[totalKey] = addPacks(group[totalKey], packs);

    const timestamp = startsAt ?? validTimestamp(booking.created_at);
    sortTimes.set(booking.id, timestamp ? Date.parse(timestamp) : Number.POSITIVE_INFINITY);
  }

  for (const group of Object.values(groups)) {
    group.orders.sort((a, b) => (sortTimes.get(a.id)! - sortTimes.get(b.id)!) || a.id.localeCompare(b.id));
    group.remainingBySize = summarizeRemainingBySize(group.orders);
  }
  return groups;
}
