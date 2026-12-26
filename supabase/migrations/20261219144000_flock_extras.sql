-- Weight belongs to the individual even when it changes flock or life stage.
create table public.hen_weighings (
  hen_id uuid not null references public.hens(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  weighed_on date not null,
  grams integer not null check (grams between 1 and 100000),
  updated_at timestamptz not null default now(),
  primary key (hen_id, weighed_on)
);
create index hen_weighings_by_owner on public.hen_weighings(user_id, weighed_on);
alter table public.hen_weighings enable row level security;
revoke all on public.hen_weighings from public, anon, authenticated;
grant select on public.hen_weighings to authenticated;
grant select, delete on public.hen_weighings to service_role;
create policy read_hen_weighings on public.hen_weighings for select to authenticated using (
  public.has_farm_role_for_owner(user_id, 'viewer')
  and exists (select from public.hens h where h.id = hen_id and h.user_id = hen_weighings.user_id)
);

-- p_previous is the weight the editor saw. Never silently replace another
-- member's value, including when both are recording the first weight of the day.
create function public.save_hen_weight(p_hen uuid, p_day date, p_grams integer, p_previous integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare bird public.hens; actual integer;
begin
  if auth.uid() is null or p_grams is null or p_grams not between 1 and 100000 or
     p_day is null or not isfinite(p_day) or p_day > (now() at time zone 'Europe/Stockholm')::date then
    raise exception 'Kontrollera datum och vikt i gram.';
  end if;
  select * into bird from public.hens where id = p_hen and public.has_farm_role_for_owner(user_id,'editor') for update;
  if not found then raise exception 'Fågeln saknas eller kan inte redigeras.'; end if;
  if p_day < bird.birth_date or p_day > bird.death_date then raise exception 'Datumet ligger utanför fågelns livstid.'; end if;
  select grams into actual from public.hen_weighings where hen_id = p_hen and weighed_on = p_day;
  if actual is distinct from p_previous then raise exception 'Vikten har ändrats. Läs in historiken igen.' using errcode = 'P4001'; end if;
  insert into public.hen_weighings (hen_id, user_id, weighed_on, grams) values (bird.id, bird.user_id, p_day, p_grams)
    on conflict (hen_id, weighed_on) do update set grams = excluded.grams, updated_at = now()
    where hen_weighings.user_id = excluded.user_id;
  if not found then raise exception 'Vikten kunde inte sparas.'; end if;
  return p_grams;
end $$;

-- A single transaction with explicit owner and role checks. Reject the entire
-- selection if an ID is stale, repeated, already moved or belongs elsewhere.
create function public.move_flock_birds(p_target uuid, p_birds uuid[])
returns integer language plpgsql security definer set search_path = '' as $$
declare farm_owner uuid; moved integer;
begin
  if auth.uid() is null or p_target is null or p_birds is null or cardinality(p_birds) not between 1 and 500 then
    raise exception 'Välj en flock och 1–500 fåglar.';
  end if;
  select user_id into farm_owner from public.flocks
    where id = p_target and public.has_farm_role_for_owner(user_id, 'editor') for share;
  if not found then raise exception 'Flocken saknas eller kan inte redigeras.'; end if;
  -- Acquire locks in a stable order for overlapping moves.
  perform 1 from public.hens where id = any(p_birds) and user_id = farm_owner and is_active
    and flock_id is distinct from p_target order by id for update;
  get diagnostics moved = row_count;
  if moved <> cardinality(p_birds) then raise exception 'Kontrollera urvalet. Ingen fågel har flyttats.'; end if;
  update public.hens set flock_id = p_target where id = any(p_birds) and user_id = farm_owner;
  get diagnostics moved = row_count;
  if moved <> cardinality(p_birds) then raise exception 'Flytten kunde inte genomföras.'; end if;
  return moved;
end $$;
revoke all on function public.save_hen_weight(uuid,date,integer,integer), public.move_flock_birds(uuid,uuid[]) from public, anon, authenticated;
grant execute on function public.save_hen_weight(uuid,date,integer,integer), public.move_flock_birds(uuid,uuid[]) to authenticated;

-- Legacy albums keep their paths and read policies. Bind new writes to the
-- actual bird, not just the uploader, who may only be a viewer on this farm.
create policy album_bird_insert on public.hen_photos as restrictive for insert to authenticated
  with check (
    user_id = auth.uid() and file_path = photo_url
    and file_path ~ ('^' || user_id::text || '/' || hen_id::text || '/[a-zA-Z0-9_-]+[.](jpg|jpeg|png|webp)$')
    and exists (select from public.hens h where h.id = hen_id and public.has_farm_role_for_owner(h.user_id,'editor'))
  );
create policy album_bird_update on public.hen_photos as restrictive for update to authenticated
  using (exists (select from public.hens h where h.id = hen_id and public.has_farm_role_for_owner(h.user_id,'editor')))
  with check (
    user_id = auth.uid() and file_path = photo_url
    and file_path ~ ('^' || user_id::text || '/' || hen_id::text || '/[a-zA-Z0-9_-]+[.](jpg|jpeg|png|webp)$')
    and exists (select from public.hens h where h.id = hen_id and public.has_farm_role_for_owner(h.user_id,'editor'))
  );
create policy album_bird_delete on public.hen_photos as restrictive for delete to authenticated
  using (exists (select from public.hens h where h.id = hen_id and public.has_farm_role_for_owner(h.user_id,'editor')));
create policy album_editor_upload on storage.objects as restrictive for insert to authenticated
  with check (
    bucket_id <> 'hen-photos' or (
      split_part(name, '/', 1) = auth.uid()::text
      and exists (select from public.hens h where h.id::text = split_part(objects.name, '/', 2)
        and public.has_farm_role_for_owner(h.user_id, 'editor'))
    )
  );

-- Include species in new handoffs, preserving the original hen-only default
-- for older links. Private album and weight data do not travel with a pass.
create or replace function public.create_hen_handoff(p_hen uuid,p_photo boolean,p_parents boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare bird public.hens; payload jsonb; pass uuid;
begin
 select * into bird from public.hens where id=p_hen and user_id=auth.uid() for update;
 if not found then raise exception 'Välj en fågel som tillhör dig.'; end if;
 payload:=jsonb_build_object('name',bird.name,'species',bird.species,'breed',bird.breed,'birth_date',bird.birth_date,'hen_type',bird.hen_type,'color',bird.color,
   'photo',case when p_photo and bird.image_url like 'https://%' then bird.image_url end,
   'mother',case when p_parents then (select name from public.hens where id=bird.mother_id and user_id=bird.user_id) end,
   'father',case when p_parents then (select name from public.hens where id=bird.father_id and user_id=bird.user_id) end);
 update public.hen_handoffs set revoked_at=now() where hen_id=p_hen and revoked_at is null;
 insert into public.hen_handoffs(owner_id,hen_id,payload) values(bird.user_id,bird.id,payload) returning token into pass;
 return pass;
end $$;
create or replace function public.receive_hen_handoff(p_token uuid,p_flock uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare pass public.hen_handoffs; uid uuid:=auth.uid(); payload jsonb; imported uuid; parent_note text;
begin
 select * into pass from public.hen_handoffs where token=p_token for update;
 if uid is null or not found or pass.revoked_at is not null or pass.expires_at<=now() or pass.owner_id=uid then raise exception 'Passet är inte tillgängligt för inflyttning.'; end if;
 if pass.claimed_by is not null then
   if pass.claimed_by=uid and pass.imported_id is not null then return pass.imported_id; end if;
   raise exception 'Passet är redan använt.';
 end if;
 if p_flock is not null and not exists(select 1 from public.flocks where id=p_flock and user_id=uid) then raise exception 'Välj din egen flock.'; end if;
 payload:=pass.payload;
 parent_note:=nullif(concat_ws(E'\n',case when payload->>'mother' is not null then 'Mor enligt hönspasset: '||(payload->>'mother') end,case when payload->>'father' is not null then 'Far enligt hönspasset: '||(payload->>'father') end),'');
 insert into public.hens(user_id,name,species,breed,hen_type,birth_date,color,image_url,notes,flock_id,is_active)
 values(uid,payload->>'name',coalesce(payload->>'species','chicken'),payload->>'breed',payload->>'hen_type',(payload->>'birth_date')::date,payload->>'color',payload->>'photo',parent_note,p_flock,true) returning id into imported;
 update public.hen_handoffs set imported_id=imported,claimed_by=uid where token=p_token;
 return imported;
end $$;
