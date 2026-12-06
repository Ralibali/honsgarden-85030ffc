import { useState } from 'react';
import PickupList from '@/components/egg-sales/PickupList';
import { localCalendarDate } from '@/lib/datetime';
import type { EggPickupBooking } from '@/lib/eggPickupList';
import { addDaysIso } from '@/lib/isoDay';

function pickupWindow(day: string, hour: string) {
  return {
    starts_at: `${day}T${hour}:00:00Z`,
    ends_at: `${day}T${hour}:30:00Z`,
    label: 'Vid gårdsgrinden',
  };
}

function exampleBookings(): EggPickupBooking[] {
  const today = localCalendarDate(new Date(), 'Europe/Stockholm');
  const yesterday = addDaysIso(today, -1)!;
  const tomorrow = addDaysIso(today, 1)!;

  return [
    {
      id: 'demo-elsa', customer_name: 'Elsa', packs: 2, eggs_per_pack_snapshot: 12,
      status: 'packed', egg_sale_pickup_slots: pickupWindow(today, '09'),
    },
    {
      id: 'demo-arvid', customer_name: 'Arvid', pickup_person_name: 'Moa',
      packs: 3, eggs_per_pack_snapshot: 6, status: 'confirmed',
      egg_sale_pickup_slots: pickupWindow(today, '15'),
    },
    {
      id: 'demo-inge', customer_name: 'Inge', packs: 1, eggs_per_pack_snapshot: 12,
      status: 'reserved', egg_sale_pickup_slots: pickupWindow(tomorrow, '11'),
    },
    {
      id: 'demo-rut', customer_name: 'Rut', packs: 2, eggs_per_pack_snapshot: 6,
      status: 'reserved', egg_sale_pickup_slots: null,
    },
    {
      id: 'demo-maja', customer_name: 'Maja', packs: 1, eggs_per_pack_snapshot: 12,
      status: 'packed', egg_sale_pickup_slots: pickupWindow(yesterday, '14'),
    },
  ];
}

export default function DemoPickupList() {
  const [bookings] = useState(exampleBookings);

  return (
    <div className="space-y-4">
      <h1 className="font-serif text-3xl">Agdas äggbod</h1>
      <PickupList bookings={bookings} />
    </div>
  );
}
