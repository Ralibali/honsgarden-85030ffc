import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { hatchSpecies, isSpecies, speciesKeys, type Species } from '@/lib/hatchSpecies';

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

export function SpeciesField({ value, onChange }: { value: string; onChange: (value: Species) => void }) {
  return (
    <label className="block text-sm font-medium">
      Art
      <select className="mt-1.5 block w-full min-h-11 rounded-xl border border-input bg-background px-3 text-base"
        value={value}
        onChange={event => { if (isSpecies(event.target.value)) onChange(event.target.value); }}>
        {speciesKeys.map(code => <option value={code} key={code}>{hatchSpecies[code].label}</option>)}
      </select>
    </label>
  );
}

export function HatchOrigin({ session, owner }: { session: string; owner: string }) {
  const { user } = useAuth();
  const origin = useQuery({
    queryKey: ['bird-hatch-origin', user?.id, owner, session],
    enabled: !!user?.id,
    queryFn: async () => {
      const { supabase } = await import('@/integrations/supabase/client');
      const { data, error } = await supabase.from('hatch_sessions')
        .select('name,actual_hatch_date').eq('id', session).eq('user_id', owner).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  return origin.data ? (
    <p className="mt-2 text-sm text-muted-foreground break-words">
      Kull · {origin.data.name}{origin.data.actual_hatch_date && ' · ' + origin.data.actual_hatch_date}
    </p>
  ) : null;
}
