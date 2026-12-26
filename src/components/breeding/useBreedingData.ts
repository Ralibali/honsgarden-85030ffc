import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { hasCapability } from '@/lib/entitlements';
import { getFarmUserIds } from '@/lib/farmScope';
import { withRequestTimeout } from '@/lib/requestTimeout';
import { selectAll } from '@/lib/selectAll';
import type { HatchRow } from './hatchStats';
import type { PedigreeBird } from './kinship';

export type BreedingBird = PedigreeBird & {
  species: string;
  hen_type: string;
  is_active: boolean;
  breed: string | null;
  birth_date: string | null;
};

const queryOptions = { gcTime: 0, staleTime: 0, retry: false, networkMode: 'always' } as const;

export function useBreedingBirds(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    ...queryOptions,
    queryKey: ['breeding-values', 'birds', user?.id],
    enabled: enabled && hasCapability(user, 'advanced_analytics'),
    queryFn: () => withRequestTimeout(async (signal): Promise<BreedingBird[]> => {
      const owners = await getFarmUserIds();
      // Inactive birds still matter as ancestors. Only the pickers filter them out.
      const { data, error } = await selectAll(() => supabase.from('hens')
        .select('id,name,mother_id,father_id,breed,hen_type,is_active,species,birth_date')
        .in('user_id', owners).order('name').order('id').abortSignal(signal));
      if (error) throw error;
      return data ?? [];
    }),
  });
}

export function useHatchRows() {
  const { user } = useAuth();
  return useQuery({
    ...queryOptions,
    queryKey: ['hatch_sessions', 'statistics', user?.id],
    enabled: hasCapability(user, 'advanced_analytics'),
    queryFn: () => withRequestTimeout(async (signal): Promise<HatchRow[]> => {
      const owners = await getFarmUserIds();
      // Confirmed incubations already have a linked session. Counting both tables would duplicate them.
      const [sessions, pairs] = await Promise.all([
        selectAll(() => supabase.from('hatch_sessions')
          .select('id,name,set_date,species,breed,incubator_type,breeding_pair_id,eggs_set,eggs_hatched')
          .in('user_id', owners).order('set_date', { ascending: false }).order('id').abortSignal(signal)),
        selectAll(() => supabase.from('breeding_pairs').select('id,name')
          .in('user_id', owners).order('id').abortSignal(signal)),
      ]);
      if (sessions.error) throw sessions.error;
      if (pairs.error) throw pairs.error;
      const names = new Map(pairs.data?.map(pair => [pair.id, pair.name]));
      return sessions.data?.map(row => ({
        ...row,
        pairName: row.breeding_pair_id ? names.get(row.breeding_pair_id) : undefined,
      })) ?? [];
    }),
  });
}

// A batch must reference a pair owned by the account creating it. That pair
// may include other farm members' birds or ancestors no longer active.
export async function getPairsForHatch(owner: string) {
  return withRequestTimeout(async signal => {
    const owners = await getFarmUserIds();
    if (!owners.includes(owner)) throw new Error('Kontot saknas på gården.');
    const [pairs, birds] = await Promise.all([
      selectAll(() => supabase.from('breeding_pairs').select('id,user_id,name,hen_ids,rooster_id')
        .eq('user_id', owner).order('name').order('id').abortSignal(signal)),
      selectAll(() => supabase.from('hens').select('id,species')
        .in('user_id', owners).order('id').abortSignal(signal)),
    ]);
    if (pairs.error) throw pairs.error;
    if (birds.error) throw birds.error;
    const speciesById = new Map(birds.data?.map(b => [b.id, b.species]));
    return (pairs.data ?? []).flatMap(pair => {
      const ids = pair.rooster_id ? [pair.rooster_id, ...pair.hen_ids] : pair.hen_ids;
      const species = ids.map(id => speciesById.get(id));
      return pair.user_id === owner && species.length && species.every(s => s && s === species[0])
        ? [{ ...pair, species }] : [];
    });
  });
}

export function useBreedingStock() {
  const { user } = useAuth();
  return useQuery({
    ...queryOptions,
    queryKey: ['breeding-values', 'stock', user?.id],
    enabled: !!user?.id,
    queryFn: () => withRequestTimeout(async signal => {
      const owners = await getFarmUserIds();
      const [birds, roles] = await Promise.all([
        selectAll(() => supabase.from('hens').select('id,user_id,name,hen_type,breed,species,is_active')
          .in('user_id', owners).order('name').order('id').abortSignal(signal)),
        Promise.all(owners.map(async owner => {
          if (owner === user?.id) return owner;
          const { data, error } = await supabase.rpc('has_farm_role_for_owner', {
            _owner_uid: owner, _required_role: 'editor',
          }).abortSignal(signal);
          if (error) throw error;
          return data === true ? owner : null;
        })),
      ]);
      if (birds.error) throw birds.error;
      const editable = new Set(roles);
      return birds.data?.map(bird => ({ ...bird, selectable: bird.is_active && editable.has(bird.user_id) })) ?? [];
    }),
  });
}
