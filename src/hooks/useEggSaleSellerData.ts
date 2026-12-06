import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import type { SellerBasket, SellerBooking, SellerListing } from '@/lib/eggSalesSeller';
import type { EggPickupBooking } from '@/lib/eggPickupList';
import { atomicEggOrdersEnabled } from '@/lib/eggSalePricing';
import { readSellerPages } from '@/lib/readSellerPages';

async function verifyOwner(expectedId: string | undefined) {
  const { data, error } = await supabase.auth.getUser();
  if (error || !expectedId || data.user?.id !== expectedId) throw new Error('Logga in igen för att hämta din äggbod.');
  return expectedId;
}

/** The seller surfaces share queries, scoped to the signed-in account. */
export function useSellerListings() {
  const { user } = useAuth();
  return useQuery<SellerListing[]>({
    queryKey: ['agda-pro-listings', user?.id],
    enabled: Boolean(user?.id),
    queryFn: async ({ signal }) => {
      const owner = await verifyOwner(user?.id);
      return readSellerPages<SellerListing>((from, to) => supabase.from('public_egg_sale_listings').select('*').eq('user_id', owner).order('updated_at', { ascending: false }).order('id').range(from, to).abortSignal(signal));
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}

export function useSellerBookings() {
  const { user } = useAuth();
  return useQuery<SellerBooking[]>({
    queryKey: ['agda-pro-bookings', user?.id],
    enabled: Boolean(user?.id),
    queryFn: async ({ signal }) => {
      const owner = await verifyOwner(user?.id);
      return readSellerPages<SellerBooking>((from, to) => supabase.from('public_egg_sale_bookings').select('*').eq('seller_user_id', owner).order('created_at', { ascending: false }).order('id').range(from, to).abortSignal(signal));
    },
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
}

const pickupSlots = 'egg_sale_pickup_slots(starts_at,ends_at,label)';
const pickupFields = 'id,customer_name,pickup_person_name,status,payment_status,packs,packed_at,picked_up_at,cancelled_at,refunded_at,no_show_at,created_at';

function listingBookingPage(owner: string, listingId: string, fields: string, from: number, to: number, signal: AbortSignal) {
  return supabase.from('public_egg_sale_bookings').select(fields)
    .eq('seller_user_id', owner).eq('listing_id', listingId)
    .order('created_at', { ascending: false }).order('id')
    .range(from, to).abortSignal(signal);
}

export function useSellerPickupBookings(listingId: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['seller-pickups', listingId, user?.id],
    enabled: Boolean(user?.id && listingId),
    queryFn: async ({ signal }) => {
      const owner = await verifyOwner(user?.id);
      let packSizeFields = ['eggs_per_pack_snapshot', 'basket_eggs'];
      return readSellerPages<EggPickupBooking>(async (from, to) => {
        for (;;) {
          const fields = [pickupFields, ...packSizeFields, pickupSlots].join(',');
          const result = await listingBookingPage(owner, listingId, fields, from, to, signal)
            .is('picked_up_at', null).is('cancelled_at', null).is('no_show_at', null).is('refunded_at', null)
            .returns<EggPickupBooking[]>();
          // Optional migrations added two independent sources for the accepted pack size.
          const missing = result.error?.code === '42703' && packSizeFields.find(field => result.error.message.includes(field));
          if (!missing) return result;
          packSizeFields = packSizeFields.filter(field => field !== missing);
        }
      });
    },
    refetchInterval: 30_000,
  });
}

type BoardBooking = SellerBooking & {
  egg_sale_pickup_slots?: EggPickupBooking['egg_sale_pickup_slots'];
  egg_sale_booking_tokens?: { token: string } | null;
};

export function useSellerBoardBookings(listingId: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['dash-bookings', listingId, user?.id],
    enabled: Boolean(user?.id && listingId),
    queryFn: async ({ signal }) => {
      const owner = await verifyOwner(user?.id);
      const fields = atomicEggOrdersEnabled
        ? `*,${pickupSlots},egg_sale_booking_tokens(token)`
        : `*,${pickupSlots}`;
      return readSellerPages<BoardBooking>((from, to) =>
        listingBookingPage(owner, listingId, fields, from, to, signal).returns<BoardBooking[]>());
    },
    refetchInterval: 30_000,
  });
}

export function useSellerBasket() {
  const { user } = useAuth();
  return useQuery<SellerBasket | null>({
    queryKey: ['egg-basket', user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      await verifyOwner(user?.id);
      const { data, error } = await supabase.rpc('my_egg_basket');
      if (error) throw error;
      return data as unknown as SellerBasket | null;
    },
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
}
