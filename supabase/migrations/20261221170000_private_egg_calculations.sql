-- Private forecasts. No writes to hens, egg logs, expenses or sales.
create table public.egg_calculations (
  user_id uuid primary key references auth.users(id) on delete cascade,
  draft_id uuid not null,
  flock_id uuid references public.flocks(id) on delete cascade,
  started_on date not null,
  hen_count integer not null check (hen_count between 1 and 500),
  eggs_per_hen_week numeric not null check (eggs_per_hen_week between 0 and 7),
  feed_cost_month numeric not null check (feed_cost_month between 0 and 10000000),
  other_cost_month numeric not null check (other_cost_month between 0 and 10000000),
  egg_price numeric not null check (egg_price between 0 and 10000000)
);
alter table public.egg_calculations enable row level security;
revoke all on public.egg_calculations from public, anon, authenticated;
grant select, delete on public.egg_calculations to authenticated;
create policy read_private_calculation on public.egg_calculations for select to authenticated
  using (user_id = (select auth.uid()));
create policy delete_private_calculation on public.egg_calculations for delete to authenticated
  using (user_id = (select auth.uid()));

-- One active calculation per account. A retry of the same draft is harmless.
-- A stale tab cannot overwrite another saved calculation or create a second flock.
create function public.save_egg_calculation(
  p_account uuid, p_draft uuid, p_previous uuid, p_start date,
  p_flock uuid, p_create_flock boolean, p_hens integer, p_rate numeric,
  p_feed numeric, p_other numeric, p_price numeric
) returns public.egg_calculations language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  saved public.egg_calculations;
begin
  if owner_id is null or p_account is distinct from owner_id then
    raise exception 'Fel konto.';
  end if;
  -- Serialise saves even when there is no previous row to lock.
  perform pg_advisory_xact_lock(hashtextextended('egg-calculation:' || owner_id::text, 0));
  select * into saved from public.egg_calculations where user_id = owner_id for update;
  if saved.draft_id = p_draft then return saved; end if;
  if saved.draft_id is distinct from p_previous then raise exception 'Kalkylen har ändrats.'; end if;
  if p_start is null or abs(p_start - current_date) > 1 then raise exception 'Fel startdag.'; end if;
  if p_create_flock then
    if p_flock is not null or exists(select 1 from public.flocks where user_id = owner_id) then
      raise exception 'Välj en befintlig flock.';
    end if;
    insert into public.flocks (user_id, name) values (owner_id, 'Min flock') returning id into p_flock;
  elsif p_flock is not null and not exists(
    select 1 from public.flocks where id = p_flock and user_id = owner_id
  ) then raise exception 'Välj en egen flock.'; end if;

  delete from public.egg_calculations where user_id = owner_id;
  insert into public.egg_calculations
    (user_id, draft_id, flock_id, started_on, hen_count, eggs_per_hen_week, feed_cost_month, other_cost_month, egg_price)
    values (owner_id, p_draft, p_flock, p_start, p_hens, p_rate, p_feed, p_other, p_price)
    returning * into saved;
  return saved;
end $$;
revoke all on function public.save_egg_calculation(uuid,uuid,uuid,date,uuid,boolean,integer,numeric,numeric,numeric,numeric) from public,anon,authenticated;
grant execute on function public.save_egg_calculation(uuid,uuid,uuid,date,uuid,boolean,integer,numeric,numeric,numeric,numeric) to authenticated;
