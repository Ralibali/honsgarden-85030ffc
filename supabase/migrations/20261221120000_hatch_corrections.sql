-- Let a farm correct what it has typed. Clients still have no direct UPDATE on
-- a batch: every change locks it, checks the farm role and compares what the
-- editor saw. Nothing a person has added since is ever removed.

-- True only for a profile that the outcome created and nobody has filled in.
-- Foreign keys are read from the catalog, so a table added later counts too.
-- Flock and parents are not own data: they are kept or chosen again.
create function public.hatch_chick_is_blank(p_hen uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare link record; used boolean;
begin
  if not exists (
    select 1 from public.hens h join public.hatch_sessions s on s.id=h.hatch_session_id
      where h.id=p_hen and h.hen_type='chick' and h.is_active and h.breed is not distinct from s.breed
        and h.name ~ '^(Kyckling|Ankunge|Gåsunge|Vaktelkyckling|Kalkonkyckling) [0-9]+$'
        and not exists (
          select 1 from jsonb_each(to_jsonb(h) - array['id','user_id','created_at','updated_at','name','species',
            'breed','hen_type','is_active','birth_date','flock_id','mother_id','father_id','hatch_session_id']) extra
          where extra.value not in ('null'::jsonb,'""'::jsonb))
  ) then return false; end if;
  for link in
    select c.conrelid::regclass as source, a.attname as field from pg_catalog.pg_constraint c
      join pg_catalog.pg_attribute a on a.attrelid=c.conrelid and a.attnum=c.conkey[1]
      where c.contype='f' and c.confrelid='public.hens'::regclass
  loop
    execute format('select exists(select 1 from %s where %I=$1)',link.source,link.field) into used using p_hen;
    if used then return false; end if;
  end loop;
  return not exists (select 1 from public.breeding_pairs where p_hen=any(hen_ids));
end $$;

create function public.update_hatch(
  p_id uuid,p_version timestamptz,p_name text,p_species text,p_eggs integer,p_start date,
  p_breed text,p_incubator text,p_pair uuid
) returns void language plpgsql security definer set search_path = '' as $$
declare batch public.hatchings; highest integer; first_seen date; today date := (now() at time zone 'Europe/Stockholm')::date;
begin
  select * into batch from public.hatchings where id=p_id
    and public.has_farm_role_for_owner(user_id,'editor') for update;
  if not found or auth.uid() is null then
    raise exception 'Du kan inte ändra den här kullen.' using errcode='42501';
  end if;
  p_name := nullif(btrim(p_name),''); p_breed := nullif(btrim(p_breed),''); p_incubator := nullif(btrim(p_incubator),'');
  -- A retry after a lost response.
  if (batch.notes,batch.species,batch.egg_count,batch.start_date,batch.breed,batch.incubator_type,batch.breeding_pair_id)
    is not distinct from (p_name,p_species,p_eggs,p_start,p_breed,p_incubator,p_pair) then return; end if;
  if batch.status is distinct from 'incubating' or batch.outcome_date is not null then
    raise exception 'Ruvningen är avslutad. Ändra resultatet i stället.' using errcode='P4001';
  end if;
  if batch.updated_at is distinct from p_version then
    raise exception 'Någon annan har ändrat kullen. Stäng och öppna den igen.' using errcode='P4001';
  end if;
  if public.hatch_days(p_species) is null or p_eggs is null or p_eggs not between 1 and 1000
    or p_start is null or not isfinite(p_start) or length(p_name)>1000 then
    raise exception 'Kontrollera art, startdatum och antal ägg.';
  end if;
  select max(egg_no),min(observed_on) into highest,first_seen from public.hatch_observations where hatch_id=p_id;
  if p_eggs<highest then
    raise exception 'Ägg % finns i äggkartan. Ange minst % ägg.',highest,highest;
  end if;
  if p_start>first_seen then
    raise exception 'Äggkartan börjar %. Startdatumet kan inte vara senare.',first_seen;
  end if;
  -- One free batch is one incubation. Typing errors can always be corrected the
  -- first week, but an old batch cannot be dated forward to become the next one.
  if p_start>batch.start_date and auth.uid()=batch.user_id and not public.hatch_plus()
    and today>coalesce(batch.expected_hatch_date,batch.start_date+public.hatch_days(batch.species))+7
    and batch.created_at<now()-interval '7 days' then
    raise exception 'Kläcktiden har passerat. Registrera resultatet. För fler kullar behövs Plus.' using errcode='42501';
  end if;
  update public.hatchings set notes=p_name,species=p_species,egg_count=p_eggs,start_date=p_start,
    breed=p_breed,incubator_type=p_incubator,breeding_pair_id=p_pair,updated_at=clock_timestamp(),
    -- Keep an explicit date on an older batch unless its basis has changed.
    expected_hatch_date=case when (p_start,p_species) is distinct from (batch.start_date,batch.species)
      then p_start+public.hatch_days(p_species) else batch.expected_hatch_date end
    where id=p_id;
end $$;

-- Late hatchers and typing errors, at any time and without the free/Plus limit.
create function public.correct_hatch_outcome(
  p_id uuid,p_count integer,p_day date,p_add_birds boolean,p_previous_count integer,p_previous_day date
) returns void language plpgsql security definer set search_path = '' as $$
declare batch public.hatchings; marked integer; removed integer; surplus integer; blank uuid[]; latest integer;
  today date := (now() at time zone 'Europe/Stockholm')::date;
begin
  select * into batch from public.hatchings where id=p_id
    and public.has_farm_role_for_owner(user_id,'editor') for update;
  if not found or auth.uid() is null then
    raise exception 'Du kan inte ändra den här kullen.' using errcode='42501';
  end if;
  if batch.outcome_date is null or batch.hatched_count is null then
    raise exception 'Kullen har inget resultat att ändra.' using errcode='P4001';
  end if;
  if (batch.hatched_count,batch.outcome_date) is not distinct from (p_count,p_day) then return; end if;
  if (batch.hatched_count,batch.outcome_date) is distinct from (p_previous_count,p_previous_day) then
    raise exception 'Någon annan har ändrat resultatet. Stäng och öppna det igen.' using errcode='P4001';
  end if;
  if p_count is null or p_count not between 0 and least(batch.egg_count,1000)
    or p_day is null or p_day not between batch.start_date and today then
    raise exception 'Kontrollera antal kläckta och datum.';
  end if;
  select count(*) filter (where status='hatched'),count(*) filter (where status='removed')
    into marked,removed from (
      select distinct on (egg_no) status from public.hatch_observations where hatch_id=batch.id
        order by egg_no,observed_on desc,created_at desc,id asc
    ) current_eggs;
  if p_count<marked or p_count>batch.egg_count-removed then
    raise exception 'Äggkartan visar % kläckta och % borttagna. Kontrollera resultatet.',marked,removed
      using errcode='P4002';
  end if;
  select max(week_no) into latest from public.hatch_weeks where hatch_id=batch.id and chick_count>p_count;
  if latest is not null then
    raise exception 'Vecka % har fler kycklingar än så. Ändra veckan först.',latest using errcode='P4004';
  end if;
  select max(week_no) into latest from public.hatch_weeks where hatch_id=batch.id;
  if p_day+7*(latest-1)>today then
    raise exception 'Vecka % är redan noterad. Välj ett tidigare datum.',latest using errcode='P4004';
  end if;

  perform 1 from public.hens where hatch_session_id=batch.outcome_session_id order by id for update;
  if p_day<>batch.outcome_date then
    if exists (select 1 from public.hens h where h.hatch_session_id=batch.outcome_session_id
      and h.birth_date=batch.outcome_date and (h.death_date<p_day or exists (
        select 1 from public.hen_weighings w where w.hen_id=h.id and w.weighed_on<p_day))) then
      raise exception 'En kyckling har uppgifter från före det datumet.' using errcode='P4004';
    end if;
    update public.hens set birth_date=p_day
      where hatch_session_id=batch.outcome_session_id and birth_date=batch.outcome_date;
  end if;
  if p_count>batch.hatched_count and p_add_birds and batch.outcome_session_id is not null then
    -- Siblings share a flock and parents only when all existing profiles agree.
    insert into public.hens(user_id,flock_id,name,birth_date,hen_type,is_active,mother_id,father_id,hatch_session_id,species,breed)
      select batch.user_id,case when family.flocks=1 then family.flock else s.flock_id end,
        (case s.species when 'duck' then 'Ankunge' when 'muscovy' then 'Ankunge' when 'goose' then 'Gåsunge'
          when 'quail' then 'Vaktelkyckling' when 'turkey' then 'Kalkonkyckling' else 'Kyckling' end) || ' ' || i,
        p_day,'chick',true,case when family.mothers=1 then family.mother end,case when family.fathers=1 then family.father end,
        s.id,s.species,s.breed
      from public.hatch_sessions s cross join (
        select count(distinct coalesce(flock_id,'00000000-0000-0000-0000-000000000000')) as flocks,(array_agg(flock_id))[1] as flock,
          count(distinct coalesce(mother_id,'00000000-0000-0000-0000-000000000000')) as mothers,(array_agg(mother_id))[1] as mother,
          count(distinct coalesce(father_id,'00000000-0000-0000-0000-000000000000')) as fathers,(array_agg(father_id))[1] as father
        from public.hens where hatch_session_id=batch.outcome_session_id
      ) family cross join generate_series(batch.hatched_count+1,p_count) i
      where s.id=batch.outcome_session_id;
  end if;
  select count(*)-p_count into surplus from public.hens where hatch_session_id=batch.outcome_session_id;
  if p_count<batch.hatched_count and surplus>0 then
    select array_agg(id) into blank from (
      select id from public.hens where hatch_session_id=batch.outcome_session_id and public.hatch_chick_is_blank(id)
        order by substring(name from '[0-9]+$')::numeric desc,id limit surplus
    ) spare;
    if coalesce(cardinality(blank),0)<surplus then
      raise exception 'Du har fler kycklingprofiler med egna uppgifter än så. Ta bort de profiler som inte stämmer först.'
        using errcode='P4004';
    end if;
    delete from public.hens where id=any(blank);
  end if;
  update public.hatch_sessions set eggs_hatched=p_count,actual_hatch_date=p_day where id=batch.outcome_session_id;
  update public.hatchings set hatched_count=p_count,outcome_date=p_day,updated_at=clock_timestamp() where id=p_id;
end $$;

-- For a result saved on the wrong batch or too early. Once there are weekly
-- notes or used profiles the result is corrected instead.
create function public.reopen_hatch(p_id uuid,p_previous_count integer,p_previous_day date)
returns void language plpgsql security definer set search_path = '' as $$
declare batch public.hatchings;
begin
  select * into batch from public.hatchings where id=p_id
    and public.has_farm_role_for_owner(user_id,'editor') for update;
  if not found or auth.uid() is null then
    raise exception 'Du kan inte ändra den här kullen.' using errcode='42501';
  end if;
  if batch.status='incubating' and batch.outcome_date is null then return; end if;
  if batch.outcome_session_id is null or batch.outcome_date is null then
    raise exception 'Den här kullen kan inte öppnas igen.' using errcode='P4004';
  end if;
  if (batch.hatched_count,batch.outcome_date) is distinct from (p_previous_count,p_previous_day) then
    raise exception 'Någon annan har ändrat resultatet. Stäng och öppna det igen.' using errcode='P4001';
  end if;
  perform 1 from public.hens where hatch_session_id=batch.outcome_session_id order by id for update;
  if exists (select 1 from public.hatch_weeks where hatch_id=p_id)
    or exists (select 1 from public.hens where hatch_session_id=batch.outcome_session_id
      and not public.hatch_chick_is_blank(id))
    -- Older results could be edited before they became read-only.
    or exists (select 1 from public.hatch_sessions s, jsonb_each(to_jsonb(s) - array['id','user_id','created_at','updated_at',
      'name','species','breed','status','flock_id','breeding_pair_id','incubator_type','set_date','expected_hatch_date',
      'actual_hatch_date','eggs_set','eggs_hatched']) extra
      where s.id=batch.outcome_session_id and extra.value not in ('null'::jsonb,'""'::jsonb)) then
    raise exception 'Kullen har egna uppgifter efter kläckningen. Ändra antal eller datum i stället.' using errcode='P4004';
  end if;
  delete from public.hens where hatch_session_id=batch.outcome_session_id;
  update public.hatchings set status='incubating',hatched_count=null,outcome_date=null,outcome_session_id=null,
    updated_at=clock_timestamp() where id=p_id;
  delete from public.hatch_sessions where id=batch.outcome_session_id;
end $$;

-- Detach first, then the client deletes the file through the Storage API: the
-- cleanup policy only lets go of files that the journal no longer refers to.
-- The path is returned again on a retry for as long as the file remains.
create function public.remove_hatch_photo(p_observation uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare entry public.hatch_observations; path text; uploader text;
begin
  select * into entry from public.hatch_observations where id=p_observation
    and public.has_farm_role_for_owner(user_id,'editor') for update;
  if not found or auth.uid() is null then
    raise exception 'Du kan inte ändra den här kullen.' using errcode='42501';
  end if;
  path := coalesce(entry.photo_path,entry.user_id::text || '/' || entry.hatch_id::text || '/' || entry.id::text || '.jpg');
  select owner_id into uploader from storage.objects where bucket_id='hatch-journal' and name=path;
  if not found and entry.photo_path is null then return null; end if;
  if auth.uid()<>entry.user_id and uploader is distinct from auth.uid()::text then
    raise exception 'Bara gårdens ägare eller den som lade till fotot kan ta bort det.' using errcode='42501';
  end if;
  update public.hatch_observations set photo_path=null where id=entry.id and photo_path is not null;
  return path;
end $$;

revoke all on function public.hatch_chick_is_blank(uuid),
  public.update_hatch(uuid,timestamptz,text,text,integer,date,text,text,uuid),
  public.correct_hatch_outcome(uuid,integer,date,boolean,integer,date),
  public.reopen_hatch(uuid,integer,date),
  public.remove_hatch_photo(uuid) from public,anon,authenticated;
grant execute on function public.update_hatch(uuid,timestamptz,text,text,integer,date,text,text,uuid),
  public.correct_hatch_outcome(uuid,integer,date,boolean,integer,date),
  public.reopen_hatch(uuid,integer,date),
  public.remove_hatch_photo(uuid) to authenticated;
