import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import type { SellerBasket, SellerBooking, SellerListing } from '@/lib/eggSalesSeller';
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
