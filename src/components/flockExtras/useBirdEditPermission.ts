import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';

export function useBirdEditPermission(owner?: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['bird-edit-role', user?.id, owner],
    enabled: !!owner && !!user?.id,
    queryFn: async () => {
      if (user?.id === owner) return true;
      const { supabase } = await import('@/integrations/supabase/client');
      const { data, error } = await supabase.rpc('has_farm_role_for_owner', {
        _owner_uid: owner, _required_role: 'editor',
      });
      if (error) throw error;
      return data === true;
    },
  });
}
