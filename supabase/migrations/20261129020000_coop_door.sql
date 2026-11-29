-- One revocable, telemetry-only credential per owner. Family members share the reading.
create table public.coop_doors (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 key_hash bytea unique not null,
 position text check(position in ('open','closed','unknown')),
 observed_at timestamptz
);
alter table public.coop_doors enable row level security;
revoke all on public.coop_doors from public,anon,authenticated;
create function public.pair_coop_door() returns text language plpgsql security definer set search_path='' as $$
declare token text := replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','');
begin
 if auth.uid() is null then raise exception 'Logga in först'; end if;
 insert into public.coop_doors(owner_id,key_hash) values(auth.uid(),sha256(convert_to(token,'UTF8')))
 on conflict(owner_id) do update set key_hash=excluded.key_hash,position=null,observed_at=null;
 return token;
end $$;
create function public.disconnect_coop_door() returns void language sql security definer set search_path='' as $$
 delete from public.coop_doors where owner_id=auth.uid()
$$;
create function public.farm_coop_doors() returns table(mine boolean,"position" text,observed_at timestamptz)
language sql stable security definer set search_path='' as $$
 select d.owner_id=auth.uid(),d.position,d.observed_at from public.coop_doors d
 where d.owner_id in(select public.get_farm_user_ids(auth.uid())) order by d.owner_id
$$;
create function public.report_coop_door(p_token text,p_position text,p_observed_at timestamptz) returns boolean
language plpgsql security definer set search_path='' as $$
declare device public.coop_doors;
begin
 if p_token is null or length(p_token)<>64 or p_position is null or p_position not in ('open','closed','unknown')
 or p_observed_at is null or p_observed_at not between now()-interval '15 minutes' and now()+interval '30 seconds'
 then raise exception 'Invalid door report'; end if;
 select * into device from public.coop_doors where key_hash=sha256(convert_to(p_token,'UTF8')) for update;
 if not found then raise exception 'Invalid door credential'; end if;
 if device.observed_at>=p_observed_at then return device.observed_at=p_observed_at and device.position=p_position; end if;
 update public.coop_doors set position=p_position,observed_at=p_observed_at where owner_id=device.owner_id;
 return true;
end $$;
revoke all on function public.pair_coop_door(),public.disconnect_coop_door(),public.farm_coop_doors(),public.report_coop_door(text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.pair_coop_door(),public.disconnect_coop_door(),public.farm_coop_doors() to authenticated;
grant execute on function public.report_coop_door(text,text,timestamptz) to anon,authenticated;
