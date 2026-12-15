import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { readFeedCostEggs, readFeedCostPurchases } from '@/lib/eggFeedCostData';
import { estimateEggFeedCost } from '@/lib/eggFeedMargin';
import { todayLocal } from '@/lib/datetime';

export function useEggFeedCost(listingOwner?: string) {
  const { user, loading } = useAuth();
  const accountId = user?.id;
  const allowed = Boolean(accountId && (!listingOwner || listingOwner === accountId));
  const feed = useQuery({
    queryKey: ['feed', accountId, 'egg-price-basis'],
    enabled: !loading && allowed,
    queryFn: ({ signal }) => readFeedCostPurchases(accountId!, signal),
    staleTime: 30_000,
  });
  const eggs = useQuery({
    queryKey: ['eggs', accountId, 'egg-price-basis'],
    enabled: !loading && allowed,
    queryFn: ({ signal }) => readFeedCostEggs(accountId!, signal),
    staleTime: 30_000,
  });
  const today = todayLocal();
  const estimate = useMemo(() => feed.data && eggs.data
    ? estimateEggFeedCost(feed.data, eggs.data, today) : null, [feed.data, eggs.data, today]);
  return {
    status: loading ? 'loading' as const : !allowed ? 'unavailable' as const
      : feed.isError || eggs.isError ? 'error' as const
      : feed.isPending || eggs.isPending ? 'loading' as const : 'ready' as const,
    // Do not expose a previous/cached account's estimate on auth or read errors.
    estimate: !loading && allowed && !feed.isError && !eggs.isError ? estimate : null,
    retry: () => { void feed.refetch(); void eggs.refetch(); },
  };
}
