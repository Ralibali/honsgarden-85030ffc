import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { todayInTz } from '@/lib/datetime';
import { useAuth } from '@/hooks/useAuth';

export function useProductionForecast() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['production-forecast', user?.id, todayInTz('Europe/Stockholm')],
    queryFn: () => api.getProductionForecast(),
    staleTime: 60_000,
    enabled: !!user?.id,
  });
}
