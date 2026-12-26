-- Pre-use rollback only. Once v2 data exists, roll back the client and leave
-- the additive schema in place. Never erase a journal, bird or used free start.
begin;
lock table public.hatchings, public.hatch_sessions, public.hens, public.hatch_observations,
  public.hatch_weeks, public.hatch_starts in access exclusive mode;
do $$
begin
  if exists(select from public.hatch_observations) or exists(select from public.hatch_weeks)
    or exists(select from public.hatchings where species<>'chicken' or breed is not null
      or incubator_type is not null or breeding_pair_id is not null)
    or exists(select from public.hatch_sessions where species<>'chicken' or breed is not null)
    or exists(select from public.hens where species<>'chicken')
    or exists(select from storage.objects where bucket_id='hatch-journal')
    or exists(select from public.hatch_starts s where
      not exists(select from public.hatchings h where h.user_id=s.user_id))
  then raise exception 'Sparade uppgifter finns. Behåll databasen och återställ endast klienten.'; end if;
end $$;

drop policy hatch_photo_cleanup on storage.objects;
drop policy hatch_photo_insert on storage.objects;
drop policy hatch_photo_read on storage.objects;
-- Keep the empty private bucket. Remove it only through the Storage API.
drop table public.hatch_weeks, public.hatch_observations;
drop function public.check_hatch_entry();
drop trigger guard_pair_species on public.breeding_pairs;
drop trigger guard_bird_species on public.hens;
drop trigger hatch_history_dates on public.hatch_sessions;
drop trigger guard_hatch_start on public.hatchings;
drop trigger check_hatch_pair on public.hatchings;
drop trigger check_history_pair on public.hatch_sessions;
drop function public.check_hatch_pair();
drop index public.hatchings_outcome_session;
drop function public.guard_pair_species(), public.guard_bird_species(), public.hatch_history_dates(), public.guard_hatch_start();
drop policy hatch_history_start on public.hatch_sessions;
drop policy hatch_history_edit on public.hatch_sessions;
drop policy hatch_history_delete on public.hatch_sessions;
drop policy hatch_no_direct_update on public.hatchings;
drop policy hatch_remove on public.hatchings;
drop policy hatch_start on public.hatchings;
drop policy hatch_read on public.hatchings;
create policy "Users manage farm hatchings" on public.hatchings for all
  using (user_id in (select public.get_farm_user_ids(auth.uid())))
  with check (user_id in (select public.get_farm_user_ids(auth.uid())));
drop function public.can_start_hatch(),public.hatch_plus(),public.hatch_days(text);
drop table public.hatch_starts;
alter table public.hatchings drop column species,drop column breed,drop column incubator_type,drop column breeding_pair_id;
alter table public.hens drop column species;
alter table public.breeding_pairs
  drop constraint breeding_pairs_flock_id_fkey,
  add constraint breeding_pairs_flock_id_fkey foreign key (flock_id) references public.flocks(id) on delete cascade;
alter table public.hatch_sessions
  drop constraint hatch_sessions_flock_id_fkey,
  add constraint hatch_sessions_flock_id_fkey foreign key (flock_id) references public.flocks(id) on delete cascade;
alter table public.hatch_sessions drop column species,drop column breed,drop column expected_hatch_date;
alter table public.hatch_sessions add column expected_hatch_date date
  generated always as (set_date + interval '21 days') stored;

-- Original contract. PostgreSQL computes expected_hatch_date from set_date.
create or replace function public.confirm_hatch_outcome(p_id uuid,p_count integer,p_day date,p_flock uuid,p_mother uuid,p_father uuid,p_add_birds boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare batch public.hatchings; session_id uuid; mother public.hens; father public.hens;
begin
  select * into batch from public.hatchings where id=p_id for update;
  if not found or auth.uid() is null or not coalesce(public.has_farm_role_for_owner(batch.user_id,'editor'),false) then
    raise exception 'Du kan inte ändra den här kläckningen.'; end if;
  if batch.outcome_date is not null then return batch.outcome_session_id; end if;
  if batch.status <> 'incubating' then raise exception 'Kläckningen är redan avslutad.'; end if;
  if p_count is null or p_count not between 0 and least(batch.egg_count,1000) or p_day is null or p_day < batch.start_date or p_day > (now() at time zone 'Europe/Stockholm')::date then
    raise exception 'Kontrollera antal kläckta och datum.'; end if;
  if p_flock is not null and not exists(select 1 from public.flocks where id=p_flock and user_id=batch.user_id) then raise exception 'Välj en flock på samma gård.'; end if;
  if p_mother is not null then
    select * into mother from public.hens where id=p_mother and user_id=batch.user_id and hen_type='hen';
    if not found then raise exception 'Kontrollera modern.'; end if;
  end if;
  if p_father is not null then
    select * into father from public.hens where id=p_father and user_id=batch.user_id and hen_type='rooster';
    if not found then raise exception 'Kontrollera fadern.'; end if;
  end if;
  insert into public.hatch_sessions(user_id,flock_id,name,set_date,actual_hatch_date,eggs_set,eggs_hatched,status)
    values(batch.user_id,p_flock,coalesce(nullif(batch.notes,''),'Kull ' || batch.start_date),batch.start_date,p_day,batch.egg_count,p_count,'hatched')
    returning id into session_id;
  if p_add_birds then
    insert into public.hens(user_id,flock_id,name,birth_date,hen_type,is_active,mother_id,father_id,hatch_session_id)
      select batch.user_id,p_flock,'Kyckling ' || i,p_day,'chick',true,p_mother,p_father,session_id from generate_series(1,p_count) i;
  end if;
  update public.hatchings set status='hatched',hatched_count=p_count,outcome_session_id=session_id,outcome_date=p_day where id=p_id;
  return session_id;
end $$;
commit;
