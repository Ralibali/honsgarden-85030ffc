import { isIsoDay } from '@/lib/isoDay';
import { getFarmUserIds } from '@/lib/farmScope';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { todayLocal } from '@/lib/datetime';

export interface ActiveKarens {
  id: string;
  title: string;
  hen_id: string | null;
  flock_id: string | null;
  egg_safe_from: string; // YYYY-MM-DD
  days_left: number;
}

export function useActiveKarens(day = todayLocal()) {
  return useQuery<ActiveKarens[]>({
    queryKey: ['active-karens', day],
    enabled: isIsoDay(day),
    queryFn: async () => {
      const { data, error } = await supabase.from('health_events')
        .select('id, title, hen_id, flock_id, egg_safe_from')
        .in('user_id', await getFarmUserIds()).or(`event_date.lte.${day},egg_hold_from.lte.${day}`).gt('egg_safe_from', day)
        .order('egg_safe_from', { ascending: true });
      if (error) throw error;
      const t = Date.parse(day);
      return (data ?? []).flatMap((e) => e.egg_safe_from ? [{
        egg_safe_from: e.egg_safe_from,
        id: e.id, title: e.title, hen_id: e.hen_id, flock_id: e.flock_id,
        days_left: Math.max(0, Math.round((new Date(e.egg_safe_from).getTime() - t) / 86400000)),
      }] : []);
    },
    staleTime: 60_000,
  });
}
