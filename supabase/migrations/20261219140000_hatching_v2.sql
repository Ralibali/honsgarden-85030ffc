-- A batch is the source of truth. Finalization, its history row and the optional
-- birds are one transaction. Existing batches and history remain in place.
alter table public.hatchings
  add column species text not null default 'chicken' check (species in ('chicken','duck','muscovy','quail','goose','turkey')),
  add column breed text check (length(breed) <= 80),
  add column incubator_type text check (length(incubator_type) <= 80),
  add column breeding_pair_id uuid references public.breeding_pairs(id) on delete set null;
alter table public.hens
  add column species text not null default 'chicken' check (species in ('chicken','duck','muscovy','quail','goose','turkey'));
alter table public.hatch_sessions
  add column species text not null default 'chicken' check (species in ('chicken','duck','muscovy','quail','goose','turkey')),
  add column breed text check (length(breed) <= 80);
-- Deleting a flock unassigns its birds. The outcome and each bird's link to
-- its birth record must survive that change, even for pre-existing sessions.
alter table public.hatch_sessions
  drop constraint hatch_sessions_flock_id_fkey,
  add constraint hatch_sessions_flock_id_fkey foreign key (flock_id) references public.flocks(id) on delete set null;
alter table public.breeding_pairs
  drop constraint breeding_pairs_flock_id_fkey,
  add constraint breeding_pairs_flock_id_fkey foreign key (flock_id) references public.flocks(id) on delete set null;
-- Original history column was generated as set_date + 21. Keep its values
-- and maintain the first estimated day on writes for all six species.
alter table public.hatch_sessions alter column expected_hatch_date drop expression if exists;
create function public.hatch_days(p_species text) returns integer
language sql immutable strict set search_path = '' as $$
  select case p_species when 'chicken' then 21 when 'duck' then 28
    when 'muscovy' then 35 when 'quail' then 17 when 'goose' then 28 when 'turkey' then 28 end;
$$;

-- Server-written billing end covers trial, Stripe, Apple and Play.
create function public.hatch_plus() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.user_id=auth.uid()
    and (p.is_lifetime_premium or (p.subscription_status='premium' and p.premium_expires_at > now())))
  or exists (select 1 from public.bundle_entitlements b where b.user_id=auth.uid()
    and b.active and b.active_until>now());
$$;

-- No FK to a batch: deleting a batch must not restore the one free start.
create table public.hatch_starts (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.hatch_starts enable row level security;
revoke all on public.hatch_starts from public, anon, authenticated;
-- Manually entered history is not a start in the tracker, before or after migration.
insert into public.hatch_starts(user_id)
  select id from auth.users where id in (select user_id from public.hatchings);
create function public.can_start_hatch() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (public.hatch_plus() or not exists (
    select 1 from public.hatch_starts where user_id=auth.uid()
  ));
$$;
revoke all on function public.hatch_plus(), public.can_start_hatch() from public, anon;
grant execute on function public.hatch_plus(), public.can_start_hatch() to authenticated;

create function public.guard_hatch_start() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is distinct from new.user_id or auth.uid() is null then
    raise exception 'Du kan bara starta en kull i ditt eget namn.' using errcode='42501';
  end if;
  if new.egg_count is null or new.egg_count not between 1 and 1000 or new.start_date is null
    or not isfinite(new.start_date) or length(new.notes)>1000
    or new.status is distinct from 'incubating' or coalesce(new.hatched_count,0)<>0
    or new.outcome_date is not null or new.outcome_session_id is not null then
    raise exception 'Kontrollera kullens startdatum, antal och status.';
  end if;
  -- The primary key also serializes two simultaneous starts. If either the
  -- INSERT or any later check fails the claim rolls back in the same statement.
  insert into public.hatch_starts(user_id) values(new.user_id) on conflict do nothing;
  if not found and not public.hatch_plus() then
    raise exception 'Första kullen är gratis. För fler kullar behövs Plus.' using errcode='42501';
  end if;
  new.expected_hatch_date := new.start_date + public.hatch_days(new.species);
  return new;
end $$;
revoke all on function public.guard_hatch_start() from public,anon,authenticated;
create trigger guard_hatch_start before insert on public.hatchings
  for each row execute function public.guard_hatch_start();

-- The previous FOR ALL policy permitted even viewers to overwrite a result.
alter table public.hatchings enable row level security;
drop policy if exists "Users manage farm hatchings" on public.hatchings;
create policy hatch_read on public.hatchings for select to authenticated
  using (public.has_farm_role_for_owner(user_id,'viewer'));
create policy hatch_start on public.hatchings for insert to authenticated
  with check (user_id=(select auth.uid()));
create policy hatch_remove on public.hatchings for delete to authenticated
  using (user_id=(select auth.uid()) and status='incubating' and outcome_date is null and outcome_session_id is null);
-- No client UPDATE path. Only confirm_hatch_outcome writes results.
create policy hatch_no_direct_update on public.hatchings as restrictive for update to authenticated
  using (false) with check (false);
-- Historical manual entries remain a Plus feature. Security-definer
-- confirmation can always write the free batch result after trial expiry.
create policy hatch_history_start on public.hatch_sessions as restrictive for insert to authenticated
  with check (user_id=(select auth.uid()) and (select public.hatch_plus()));
create index hatchings_outcome_session on public.hatchings(outcome_session_id) where outcome_session_id is not null;
create policy hatch_history_delete on public.hatch_sessions as restrictive for delete to authenticated
  using (user_id=(select auth.uid())
    and not exists (select 1 from public.hatchings h where h.outcome_session_id=hatch_sessions.id)
    and not exists (select 1 from public.hens h where h.hatch_session_id=hatch_sessions.id));
create policy hatch_history_edit on public.hatch_sessions as restrictive for update to authenticated
  using (user_id=(select auth.uid()) and (select public.hatch_plus())
    and not exists (select 1 from public.hatchings h where h.outcome_session_id=hatch_sessions.id)
    and not exists (select 1 from public.hens h where h.hatch_session_id=hatch_sessions.id))
  with check (user_id=(select auth.uid()) and (select public.hatch_plus()));

-- Calendar and historical imports share the same ownership and species checks.
create function public.check_hatch_pair() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.breeding_pair_id is not null and not exists (
    select 1 from public.breeding_pairs p where p.id=new.breeding_pair_id and p.user_id=new.user_id
      and not exists (
        select 1 from public.hens h where (h.id=p.rooster_id or h.id=any(p.hen_ids))
          and h.species<>new.species
      )
  ) then raise exception 'Kontrollera kullens art och avelspar.'; end if;
  return new;
end $$;
revoke all on function public.check_hatch_pair() from public,anon,authenticated;
create trigger check_hatch_pair before insert or update of breeding_pair_id,species on public.hatchings
  for each row execute function public.check_hatch_pair();
create trigger check_history_pair before insert or update of breeding_pair_id,species on public.hatch_sessions
  for each row execute function public.check_hatch_pair();

create function public.hatch_history_dates() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- A foreign-key cleanup must not revalidate or rewrite historical results.
  if tg_op='UPDATE' and old.flock_id is not null and new.flock_id is null and pg_trigger_depth()>1 then
    return new;
  end if;
  new.expected_hatch_date := new.set_date + public.hatch_days(new.species);
  if new.flock_id is not null and not exists (
    select 1 from public.flocks where id=new.flock_id and user_id=new.user_id
  ) then raise exception 'Välj en flock på samma gård.'; end if;
  if not isfinite(new.set_date) or new.eggs_fertile>new.eggs_set or new.eggs_hatched>new.eggs_set
    or new.eggs_hatched>new.eggs_fertile or new.actual_hatch_date<new.set_date then
    raise exception 'Kontrollera antal ägg och datum för kläckning.';
  end if;
  return new;
end $$;
revoke all on function public.hatch_history_dates() from public,anon,authenticated;
create trigger hatch_history_dates before insert or update of set_date,expected_hatch_date,species,eggs_set,eggs_fertile,eggs_hatched,actual_hatch_date,flock_id on public.hatch_sessions
  for each row execute function public.hatch_history_dates();

-- An existing family cannot silently change species through an edited profile.
create function public.guard_bird_species() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op='UPDATE' and old.species<>new.species and (
    exists(select 1 from public.hens where mother_id=new.id or father_id=new.id)
    or exists(select 1 from public.breeding_pairs where rooster_id=new.id or new.id=any(hen_ids))
    or old.hatch_session_id is not null
  ) then raise exception 'Fågelns art är knuten till dess kull eller avelspar.'; end if;
  if tg_op='UPDATE' and new.hen_type is distinct from old.hen_type and (
    (new.hen_type is distinct from 'hen' and (
      exists(select 1 from public.hens where mother_id=new.id)
      or exists(select 1 from public.breeding_pairs where new.id=any(hen_ids))))
    or (new.hen_type is distinct from 'rooster' and (
      exists(select 1 from public.hens where father_id=new.id)
      or exists(select 1 from public.breeding_pairs where rooster_id=new.id)))
  ) then raise exception 'Fågelns roll är knuten till avkomma eller avelspar.'; end if;
  if tg_op='UPDATE' and new.birth_date is distinct from old.birth_date and new.birth_date is not null and (
    exists(select 1 from public.hens h where h.id in (new.mother_id,new.father_id)
      and h.birth_date>=new.birth_date)
    or exists(select 1 from public.hens h where new.id in (h.mother_id,h.father_id)
      and h.birth_date<=new.birth_date)
  ) then raise exception 'En förälder måste vara äldre än sin avkomma.'; end if;
  -- Clearing one FK (including ON DELETE SET NULL) must work even when
  -- unrelated legacy links would not be selectable today.
  if (new.mother_id is not null and
      (tg_op='INSERT' or new.mother_id is distinct from old.mother_id or new.species<>old.species)
      and not exists (
      select 1 from public.hens h where h.id=new.mother_id and h.id<>new.id and h.hen_type='hen' and h.species=new.species
        and (h.birth_date is null or new.birth_date is null or h.birth_date<new.birth_date)
        and (h.user_id=new.user_id or public.has_farm_role_for_owner(h.user_id,'editor'))))
    or (new.father_id is not null and
      (tg_op='INSERT' or new.father_id is distinct from old.father_id or new.species<>old.species)
      and not exists (
      select 1 from public.hens h where h.id=new.father_id and h.id<>new.id and h.hen_type='rooster' and h.species=new.species
        and (h.birth_date is null or new.birth_date is null or h.birth_date<new.birth_date)
        and (h.user_id=new.user_id or public.has_farm_role_for_owner(h.user_id,'editor'))))
    or (new.hatch_session_id is not null and
      (tg_op='INSERT' or new.hatch_session_id is distinct from old.hatch_session_id or new.species<>old.species)
      and not exists (
      select 1 from public.hatch_sessions s where s.id=new.hatch_session_id and s.user_id=new.user_id and s.species=new.species))
    then raise exception 'Kontrollera art, föräldrar och ursprungskull.'; end if;
  -- Unknown dates are common. Walk only newly linked branches and deduplicate
  -- IDs with UNION so an old cycle elsewhere cannot loop indefinitely.
  if tg_op='UPDATE' and (
    (new.mother_id is not null and new.mother_id is distinct from old.mother_id)
    or (new.father_id is not null and new.father_id is distinct from old.father_id)
  ) then
    perform 1 from public.hens h where h.id in (new.mother_id,new.father_id) order by h.id for share;
    if exists (
      with recursive ancestors(id) as (
        select candidate from (values
          (case when new.mother_id is distinct from old.mother_id then new.mother_id end),
          (case when new.father_id is distinct from old.father_id then new.father_id end)
        ) parents(candidate) where candidate is not null
        union
        select parent.id from ancestors a join public.hens h on h.id=a.id
          cross join lateral (values(h.mother_id),(h.father_id)) parent(id)
          where parent.id is not null
      ) select 1 from ancestors where id=new.id
    ) then raise exception 'En fågel kan inte vara sin egen förfader.' using errcode='P4003'; end if;
  end if;
  return new;
end $$;
revoke all on function public.guard_bird_species() from public,anon,authenticated;
create trigger guard_bird_species before insert or update of species,hen_type,birth_date,mother_id,father_id,hatch_session_id on public.hens
  for each row execute function public.guard_bird_species();

create function public.guard_pair_species() returns trigger
language plpgsql security definer set search_path = '' as $$
declare pair_species text;
begin
  -- ON DELETE SET NULL must still be able to detach a removed rooster.
  if tg_op='UPDATE' and new.rooster_id is null and new.hen_ids=old.hen_ids then return new; end if;
  if new.rooster_id is not null then
    select h.species into pair_species from public.hens h where h.id=new.rooster_id and h.hen_type='rooster'
      and (h.user_id=new.user_id or public.has_farm_role_for_owner(h.user_id,'editor'));
    if not found then raise exception 'Kontrollera avelsparets tupp.'; end if;
  end if;
  if exists (
    select 1 from unnest(new.hen_ids) x(id) left join public.hens h on h.id=x.id
    where h.id is null or h.hen_type is distinct from 'hen'
      or not (h.user_id=new.user_id or public.has_farm_role_for_owner(h.user_id,'editor'))
      or h.species<>pair_species
  ) or (select count(distinct species) from public.hens where id=any(new.hen_ids))>1
    then raise exception 'Välj föräldrar av samma art från din gård.'; end if;
  if tg_op='UPDATE' then
    pair_species := coalesce(pair_species,(select species from public.hens where id=any(new.hen_ids) limit 1));
    if exists(select from public.hatchings h where h.breeding_pair_id=new.id and h.species<>pair_species)
      or exists(select from public.hatch_sessions s where s.breeding_pair_id=new.id and s.species<>pair_species)
      then raise exception 'Avelsparet har redan kullar av en annan art.'; end if;
  end if;
  return new;
end $$;
revoke all on function public.guard_pair_species() from public,anon,authenticated;
create trigger guard_pair_species before insert or update of rooster_id,hen_ids on public.breeding_pairs
  for each row execute function public.guard_pair_species();

create table public.hatch_observations (
  id uuid primary key default gen_random_uuid(),
  hatch_id uuid not null references public.hatchings(id) on delete cascade,
  user_id uuid not null,
  egg_no integer not null check(egg_no between 1 and 1000),
  status text not null default 'observed' check(status in ('observed','developing','uncertain','clear','stopped','hatched','removed')),
  note text check(length(note)<=1000),
  observed_on date not null default (now() at time zone 'Europe/Stockholm')::date,
  photo_path text unique,
  created_at timestamptz not null default now()
);
create index hatch_observations_by_egg on public.hatch_observations(hatch_id,egg_no,observed_on desc,created_at desc);
create index hatch_observations_owner on public.hatch_observations(user_id,id);
create table public.hatch_weeks (
  id uuid primary key default gen_random_uuid(),
  hatch_id uuid not null references public.hatchings(id) on delete cascade,
  user_id uuid not null,
  week_no integer not null check(week_no between 1 and 52),
  chick_count integer not null check(chick_count between 0 and 1000),
  temperature_c numeric(4,1) check(temperature_c between -50 and 80),
  note text check(length(note)<=1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(hatch_id,week_no)
);
create index hatch_weeks_owner on public.hatch_weeks(user_id,id);
alter table public.hatch_observations enable row level security;
alter table public.hatch_weeks enable row level security;
revoke all on public.hatch_observations, public.hatch_weeks from public,anon,authenticated;
grant select,insert on public.hatch_observations to authenticated;
grant select,insert,update on public.hatch_weeks to authenticated;
grant all on public.hatch_observations, public.hatch_weeks to service_role;
create policy hatch_observations_read on public.hatch_observations for select to authenticated
  using (public.has_farm_role_for_owner(user_id,'viewer'));
create policy hatch_observations_append on public.hatch_observations for insert to authenticated
  with check (public.has_farm_role_for_owner(user_id,'editor'));
create policy hatch_weeks_read on public.hatch_weeks for select to authenticated
  using (public.has_farm_role_for_owner(user_id,'viewer'));
create policy hatch_weeks_insert on public.hatch_weeks for insert to authenticated
  with check (public.has_farm_role_for_owner(user_id,'editor'));
create policy hatch_weeks_edit on public.hatch_weeks for update to authenticated
  using (public.has_farm_role_for_owner(user_id,'editor')) with check (public.has_farm_role_for_owner(user_id,'editor'));

-- Do not trust a submitted owner, completion date or number of eggs. Serialize
-- edits with confirmation so a concurrent observation cannot land after it.
create function public.check_hatch_entry() returns trigger
language plpgsql security definer set search_path = '' as $$
declare batch public.hatchings; today date := (now() at time zone 'Europe/Stockholm')::date;
begin
  select * into batch from public.hatchings where id=new.hatch_id
    and public.has_farm_role_for_owner(user_id,'editor') for update;
  if not found or auth.uid() is null then
    raise exception 'Du kan inte ändra den här kullen.' using errcode='42501';
  end if;
  new.user_id := batch.user_id;
  if tg_op='INSERT' then new.created_at := clock_timestamp(); end if;
  if tg_table_name='hatch_observations' then
    if batch.outcome_date is not null or batch.status is distinct from 'incubating'
      or new.egg_no>batch.egg_count or new.observed_on not between batch.start_date and today then
      raise exception 'Kontrollera ruvning, äggnummer och observationsdatum.';
    end if;
    if new.photo_path is not null and (
      new.photo_path<>(batch.user_id::text || '/' || batch.id::text || '/' || new.id::text || '.jpg')
      or not exists(select 1 from storage.objects where bucket_id='hatch-journal' and name=new.photo_path)
    ) then raise exception 'Fotot finns inte i den här kullen.'; end if;
  else
    if tg_op='UPDATE' and (new.id,new.hatch_id,new.week_no,new.created_at)
        is distinct from (old.id,old.hatch_id,old.week_no,old.created_at) then
      raise exception 'En veckonotering kan inte flyttas.';
    end if;
    if batch.outcome_date is null or coalesce(batch.hatched_count,0)<1
      or new.chick_count>batch.hatched_count or batch.outcome_date+7*(new.week_no-1)>today then
      raise exception 'Kontrollera kläckdatum, vecka och antalet kycklingar.';
    end if;
    new.updated_at := case when tg_op='INSERT' then clock_timestamp()
      else greatest(clock_timestamp(),old.updated_at + interval '1 microsecond') end;
  end if;
  return new;
end $$;
revoke all on function public.check_hatch_entry() from public,anon,authenticated;
create trigger check_hatch_observation before insert on public.hatch_observations
  for each row execute function public.check_hatch_entry();
create trigger check_hatch_week before insert or update on public.hatch_weeks
  for each row execute function public.check_hatch_entry();

-- Private Storage objects are scoped to owner/batch/random.jpg. Account
-- deletion traverses only the owner's prefix, including any interrupted uploads.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values ('hatch-journal','hatch-journal',false,2097152,array['image/jpeg'])
  on conflict (id) do update set public=false, file_size_limit=excluded.file_size_limit,
    allowed_mime_types=excluded.allowed_mime_types;
create policy hatch_photo_read on storage.objects for select to authenticated
  using (bucket_id='hatch-journal' and (split_part(name,'/',1)=(select auth.uid())::text or exists(
    select 1 from public.hatchings h where h.id::text=split_part(storage.objects.name,'/',2)
      and h.user_id::text=split_part(storage.objects.name,'/',1)
      and public.has_farm_role_for_owner(h.user_id,'viewer')
  )));
create policy hatch_photo_insert on storage.objects for insert to authenticated
  with check (bucket_id='hatch-journal' and name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}/[a-f0-9-]{36}[.]jpg$'
    and exists(
      select 1 from public.hatchings h where h.id::text=split_part(storage.objects.name,'/',2)
        and h.user_id::text=split_part(storage.objects.name,'/',1)
        and h.status='incubating' and h.outcome_date is null
        and public.has_farm_role_for_owner(h.user_id,'editor')
    ));
create policy hatch_photo_cleanup on storage.objects for delete to authenticated
  using (bucket_id='hatch-journal' and (split_part(name,'/',1)=(select auth.uid())::text or exists(
    select 1 from public.hatchings h where h.id::text=split_part(storage.objects.name,'/',2)
      and h.user_id::text=split_part(storage.objects.name,'/',1)
      and public.has_farm_role_for_owner(h.user_id,'editor')
  )) and not exists(select 1 from public.hatch_observations o where o.photo_path=storage.objects.name));

create or replace function public.confirm_hatch_outcome(
  p_id uuid,p_count integer,p_day date,p_flock uuid,p_mother uuid,p_father uuid,p_add_birds boolean
) returns uuid language plpgsql security definer set search_path='' as $$
declare batch public.hatchings; session_id uuid; marked integer; removed integer;
  pair public.breeding_pairs;
begin
  select * into batch from public.hatchings where id=p_id
    and public.has_farm_role_for_owner(user_id,'editor') for update;
  if not found or auth.uid() is null then
    raise exception 'Du kan inte ändra den här kläckningen.' using errcode='42501';
  end if;
  if batch.outcome_date is not null then
    -- Retry after a lost response only when the saved facts match the request.
    if batch.outcome_date=p_day and batch.hatched_count=p_count
      and exists (select 1 from public.hatch_sessions s where s.id=batch.outcome_session_id
        and s.flock_id is not distinct from p_flock)
      and (select count(*) from public.hens h where h.hatch_session_id=batch.outcome_session_id)
        = (case when p_add_birds then p_count else 0 end)
      and not exists (select 1 from public.hens h where h.hatch_session_id=batch.outcome_session_id
        and (h.mother_id is distinct from p_mother or h.father_id is distinct from p_father))
    then return batch.outcome_session_id; end if;
    raise exception 'Kullen har redan ett annat resultat. Läs in kullen igen.' using errcode='P4001';
  end if;
  if batch.status is distinct from 'incubating' then raise exception 'Kläckningen är redan avslutad.'; end if;
  if p_count is null or p_count not between 0 and least(batch.egg_count,1000)
    or p_day is null or p_day < batch.start_date or p_day > (now() at time zone 'Europe/Stockholm')::date then
    raise exception 'Kontrollera antal kläckta och datum.'; end if;
  -- Mirror listObservations: only the latest state of each egg counts.
  -- Unobserved eggs can still be counted manually.
  select count(*) filter (where status='hatched'),count(*) filter (where status='removed')
    into marked, removed from (
      select distinct on (egg_no) status from public.hatch_observations where hatch_id=batch.id
        order by egg_no, observed_on desc, created_at desc, id asc
    ) current_eggs;
  if p_count<marked or p_count>batch.egg_count-removed then
    raise exception 'Äggkartan visar % kläckta och % borttagna. Kontrollera resultatet.',marked,removed
      using errcode='P4002';
  end if;
  if batch.breeding_pair_id is not null and (p_mother is not null or p_father is not null) then
    select * into pair from public.breeding_pairs where id=batch.breeding_pair_id and user_id=batch.user_id for share;
    if not found or (p_mother is not null and not coalesce(p_mother=any(pair.hen_ids),false))
      or (p_father is not null and p_father is distinct from pair.rooster_id) then
      raise exception 'Föräldrarna måste tillhöra kullens avelspar.';
    end if;
  end if;
  if p_flock is not null and not exists(select 1 from public.flocks where id=p_flock and user_id=batch.user_id)
    then raise exception 'Välj en flock på samma gård.'; end if;
  if p_mother is not null and not exists(select 1 from public.hens where id=p_mother and user_id=batch.user_id
      and hen_type='hen' and species=batch.species and (birth_date is null or birth_date<batch.start_date)
      for share) then raise exception 'Kontrollera modern, hennes ålder och art.'; end if;
  if p_father is not null and not exists(select 1 from public.hens where id=p_father and user_id=batch.user_id
      and hen_type='rooster' and species=batch.species and (birth_date is null or birth_date<batch.start_date)
      for share) then raise exception 'Kontrollera fadern, hans ålder och art.'; end if;
  insert into public.hatch_sessions(user_id,flock_id,name,set_date,actual_hatch_date,eggs_set,eggs_hatched,
    status,species,breed,incubator_type,breeding_pair_id)
    values(batch.user_id,p_flock,coalesce(nullif(batch.notes,''),'Kull ' || batch.start_date),batch.start_date,
      p_day,batch.egg_count,p_count,'hatched',batch.species,batch.breed,batch.incubator_type,batch.breeding_pair_id)
    returning id into session_id;
  if p_add_birds then
    insert into public.hens(user_id,flock_id,name,birth_date,hen_type,is_active,mother_id,father_id,hatch_session_id,species,breed)
      select batch.user_id,p_flock,
        (case batch.species when 'duck' then 'Ankunge' when 'muscovy' then 'Ankunge' when 'goose' then 'Gåsunge'
          when 'quail' then 'Vaktelkyckling' when 'turkey' then 'Kalkonkyckling' else 'Kyckling' end) || ' ' || i,
        p_day,'chick',true,p_mother,p_father,session_id,batch.species,batch.breed
      from generate_series(1,p_count) i;
  end if;
  update public.hatchings set status='hatched',hatched_count=p_count,outcome_session_id=session_id,outcome_date=p_day where id=p_id;
  return session_id;
end $$;
revoke all on function public.confirm_hatch_outcome(uuid,integer,date,uuid,uuid,uuid,boolean) from public,anon;
grant execute on function public.confirm_hatch_outcome(uuid,integer,date,uuid,uuid,uuid,boolean) to authenticated;
