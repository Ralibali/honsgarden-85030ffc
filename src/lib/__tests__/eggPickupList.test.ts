import { describe, expect, it } from 'vitest';
import { buildEggPickupList, type EggPickupBooking } from '../eggPickupList';

const now = new Date('2026-07-04T22:15:00Z'); // 5 juli i Stockholm

function booking(id: string, startsAt: string | null, extra: Partial<EggPickupBooking> = {}): EggPickupBooking {
  return {
    id,
    customer_name: 'Kund',
    packs: 2,
    status: 'reserved',
    egg_sale_pickup_slots: startsAt ? { starts_at: startsAt } : null,
    ...extra,
  };
}

describe('säljarens hämtlista', () => {
  it('grupperar enligt svenskt kalenderdygn och behåller öppna bokningar vars hämtdag har passerat', () => {
    const rows = [
      booking('tomorrow', '2026-07-05T22:00:00Z'),
      booking('prior', '2026-07-04T21:59:59Z'),
      booking('late', '2026-07-05T21:59:59Z'),
      booking('midnight', '2026-07-04T22:00:00Z'),
      booking('invalid', 'ogiltig tid'),
      booking('no-slot', null),
    ];
    const list = buildEggPickupList(rows, now);
    expect(list.today.orders.map(row => row.id)).toEqual(['midnight', 'late']);
    expect(list.upcoming.orders.map(row => row.id)).toEqual(['tomorrow']);
    expect(list.overdue.orders.map(row => row.id)).toEqual(['prior']);
    expect(list.unscheduled.orders.map(row => row.startsAt)).toEqual([null, null]);
  });

  it('visar öppna betalda bokningar men utelämnar avslutade och historiskt hämtade', () => {
    const timestamp = now.toISOString();
    const closed = [
      { status: 'cancelled' }, { status: 'no_show' }, { status: 'refunded' }, { status: 'picked_up' },
      { status: 'paid', picked_up_at: timestamp }, { status: 'packed', payment_status: 'refunded' },
      { cancelled_at: timestamp }, { no_show_at: timestamp }, { refunded_at: timestamp },
    ];
    const rows = closed.map((state, index) => booking(`closed-${index}`, null, state));
    rows.push(booking('paid', null, { status: 'paid', payment_status: 'paid' }));
    const list = buildEggPickupList(rows, now);
    expect(list.unscheduled.orders.map(row => row.id)).toEqual(['paid']);
    expect(list.unscheduled.remainingPacks).toBe(2);
  });

  it('räknar kartor per packstatus och använder den bokade förpackningsstorleken', () => {
    const rows = [
      booking('snapshot', null, { status: 'confirmed', packs: 3, eggs_per_pack_snapshot: 6, basket_eggs: 36 }),
      booking('packed-before-paid', null, { status: 'paid', packed_at: now.toISOString(), packs: 2, basket_eggs: 24 }),
      booking('packed', null, { status: 'packed', packs: 1 }),
      booking('no-size', null, { packs: 2, basket_eggs: 5 }),
    ];
    const group = buildEggPickupList(rows, now).unscheduled;
    expect(group.packedPacks).toBe(3);
    expect(group.remainingPacks).toBe(5);
    expect(group.orders.map(order => [order.id, order.eggsPerPack, order.packed])).toEqual([
      ['no-size', null, false], ['packed', null, true], ['packed-before-paid', 12, true], ['snapshot', 6, false],
    ]);
  });

  it('visar antal som okänt när packantalet saknas, utan att tappa beställningen eller den andra summan', () => {
    const group = buildEggPickupList([
      booking('a', null, { packs: undefined }), booking('b', null, { packs: 4 }),
      booking('c', null, { status: 'packed', packs: 1 }),
    ], now).unscheduled;
    expect(group.orders).toHaveLength(3);
    expect(group.orders[0].packs).toBeNull();
    expect(group.remainingPacks).toBeNull();
    expect(group.packedPacks).toBe(1);
  });

  it('summerar opackade kartor per storlek och behåller okända antal inom rätt storlek', () => {
    const rows = [
      booking('1', null, { eggs_per_pack_snapshot: 12, packs: undefined }),
      booking('2', null, { eggs_per_pack_snapshot: 12, packs: 4 }),
      booking('3', null, { basket_eggs: 12, packs: 2 }),
      booking('4', null, { eggs_per_pack_snapshot: 6, packs: 3 }),
      booking('5', null, { status: 'packed', eggs_per_pack_snapshot: 6, packs: 7 }),
      booking('6', null, { packs: 1 }),
      booking('7', now.toISOString(), { eggs_per_pack_snapshot: 30, packs: 2 }),
    ];
    const list = buildEggPickupList(rows, now);
    expect(list.unscheduled.remainingBySize).toEqual([
      { eggsPerPack: 6, packs: 5 }, { eggsPerPack: 12, packs: null }, { eggsPerPack: null, packs: 1 },
    ]);
    expect(list.today.remainingBySize).toEqual([{ eggsPerPack: 30, packs: 2 }]);
    expect(list.upcoming.remainingBySize).toEqual([]);
  });

  it('visar ombud och bokat tidsintervall, och har stabil sortering även om svaret byter ordning', () => {
    const startsAt = '2026-07-05T10:00:00Z';
    const endsAt = '2026-07-05T11:00:00Z';
    const rows = [
      booking('b', startsAt),
      booking('a', startsAt, {
        customer_name: ' Kund ', pickup_person_name: ' Ombud ',
        egg_sale_pickup_slots: { starts_at: startsAt, ends_at: endsAt, label: ' Grind ' },
      }),
      booking('older', null, { created_at: '2026-06-01T10:00:00Z' }),
      booking('newer', null, { created_at: '2026-06-02T10:00:00Z' }),
    ];
    const list = buildEggPickupList(rows, now);
    expect(buildEggPickupList([...rows].reverse(), now)).toEqual(list);
    expect(list.today.orders[0]).toMatchObject({ id: 'a', startsAt, endsAt, slotLabel: 'Grind', customerName: 'Kund', pickupPerson: 'Ombud' });
    expect(list.today.orders[1].pickupPerson).toBeNull();
    expect(list.unscheduled.orders.map(order => order.id)).toEqual(['older', 'newer']);
  });
});
