-- Optional first treatment day for a course recorded on its last treatment day.
alter table public.health_events add column egg_hold_from date check (egg_hold_from<=event_date);

create index health_events_owner_egg_end on public.health_events(user_id,egg_safe_from) where egg_safe_from is not null;

-- Keep the decision with the collection. Passing the end date never releases old eggs.
create table public.egg_withdrawal_lots (
  log_id uuid primary key references public.egg_logs(id) on delete cascade,
  basis text not null,
  kind text not null check(kind in ('known','mixed')),
  held integer check(held>=0),
  revision uuid not null default gen_random_uuid(),
  previous_revision uuid
);
alter table public.egg_withdrawal_lots enable row level security;
revoke all on public.egg_withdrawal_lots from public,anon,authenticated;

-- Record the flock at the time of a new same-day observation. For older
-- collections a missing historical flock stays unknown, even if the hen moved.
create function public.capture_observed_flock() returns trigger language plpgsql security definer set search_path='' as $$
declare day_seen date;
begin
  if new.hen_id is null or new.flock_id is not null then return new; end if;
  if tg_table_name='egg_logs' then day_seen:=new.date; else day_seen:=new.event_date; end if;
  if day_seen=(now() at time zone 'Europe/Stockholm')::date then
    select h.flock_id into new.flock_id from public.hens h where h.id=new.hen_id
      and h.user_id in (select public.get_farm_user_ids(new.user_id));
  end if;
  return new;
end $$;
create trigger capture_egg_source before insert on public.egg_logs for each row execute function public.capture_observed_flock();
create trigger capture_treatment_source before insert on public.health_events for each row execute function public.capture_observed_flock();

create function public.refresh_egg_withdrawal(p_log uuid) returns void
language plpgsql security definer set search_path='' as $$
declare
  e public.egg_logs;
  prior public.egg_withdrawal_lots;
  severity integer;
  fingerprint text;
  next_kind text;
begin
  select * into e from public.egg_logs where id=p_log for update;
  if not found then return; end if;
  select * into prior from public.egg_withdrawal_lots where log_id=e.id;
  if e.count<=0 then delete from public.egg_withdrawal_lots where log_id=e.id; return; end if;

  with applicable as (
    select h.id,coalesce(h.egg_hold_from,h.event_date) as start_day,h.egg_safe_from,h.hen_id,h.flock_id,case
      when h.hen_id is null and h.flock_id is null then 2
      when h.hen_id is not null and e.hen_id is not null then case when h.hen_id=e.hen_id then 2 else 0 end
      when h.flock_id is not null and e.flock_id is not null and h.flock_id<>e.flock_id then 0
      when h.hen_id is null and h.flock_id=e.flock_id then 2
      else 1 end weight
    from public.health_events h where h.user_id in (select public.get_farm_user_ids(e.user_id))
      and coalesce(h.egg_hold_from,h.event_date)<=e.date and h.egg_safe_from>e.date
  )
  select max(weight),coalesce(string_agg(concat_ws('/',id,start_day,egg_safe_from,hen_id,flock_id,weight),',' order by id),'')
    into severity,fingerprint from applicable where weight>0;
  if severity is null and prior.log_id is null then
    delete from public.egg_withdrawal_lots where log_id=e.id; return;
  end if;
  fingerprint:=md5(concat_ws('|',e.user_id,e.date,e.count,coalesce(e.hen_id::text,''),coalesce(e.flock_id::text,''),fingerprint));
  if prior.basis=fingerprint then return; end if;
  next_kind:=case when severity=2 then 'known' else 'mixed' end;
  -- Serialize changes in saleable stock with bookings and manual sales.
  perform 1 from public.egg_baskets where user_id=e.user_id for update;
  insert into public.egg_withdrawal_lots(log_id,basis,kind,held)
    values(e.id,fingerprint,next_kind,case when next_kind='known' then e.count end)
    on conflict(log_id) do update set basis=excluded.basis,kind=excluded.kind,held=excluded.held,
      revision=gen_random_uuid(),previous_revision=null;
end $$;

-- Lock the same owners in the same order before reading the other journal.
-- This also covers a first treatment recorded concurrently with a first plock.
create function public.lock_egg_withdrawal_farm(p_owner uuid) returns void language plpgsql security definer set search_path='' as $$
declare member uuid;
begin
  for member in select distinct id from public.get_farm_user_ids(p_owner) id order by id loop
    perform pg_advisory_xact_lock(hashtextextended(member::text,18634));
  end loop;
end $$;
create function public.egg_withdrawal_on_log() returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform public.lock_egg_withdrawal_farm(new.user_id);
  perform public.refresh_egg_withdrawal(new.id);
  return null;
end $$;
create trigger egg_withdrawal_on_log after insert or update of user_id,date,count,hen_id,flock_id on public.egg_logs
for each row execute function public.egg_withdrawal_on_log();

create function public.egg_withdrawal_on_health() returns trigger language plpgsql security definer set search_path='' as $$
declare entry uuid;
begin
  if new.egg_safe_from is null and old.egg_safe_from is null then return null; end if;
  perform public.lock_egg_withdrawal_farm(coalesce(new.user_id,old.user_id));
  for entry in select e.id from public.egg_logs e where e.count>0 and
    ((e.date>=coalesce(new.egg_hold_from,new.event_date) and e.date<new.egg_safe_from and e.user_id in (select public.get_farm_user_ids(new.user_id)))
     or (e.date>=coalesce(old.egg_hold_from,old.event_date) and e.date<old.egg_safe_from and e.user_id in (select public.get_farm_user_ids(old.user_id))))
    order by e.id loop
    perform public.refresh_egg_withdrawal(entry);
  end loop;
  return null;
end $$;
create trigger egg_withdrawal_on_health after insert or delete or update of event_date,egg_hold_from,withdrawal_egg_days,egg_safe_from,hen_id,flock_id,user_id
  on public.health_events for each row execute function public.egg_withdrawal_on_health();

-- Backfill entries already collected during a recorded withdrawal.
do $$ declare entry uuid; begin
  for entry in select e.id from public.egg_logs e where e.count>0 and exists(
    select 1 from public.health_events h where coalesce(h.egg_hold_from,h.event_date)<=e.date and h.egg_safe_from>e.date
      and h.user_id in (select public.get_farm_user_ids(e.user_id))) order by e.id loop
    perform public.refresh_egg_withdrawal(entry);
  end loop;
end $$;

create function public.my_basket_withdrawals() returns table(log_id uuid,day date,eggs integer,kind text,held integer,revision uuid,source text,logged_at timestamptz)
language sql stable security definer set search_path='' as $$
  select e.id,e.date,e.count,w.kind,w.held,w.revision,coalesce(h.name,f.name,'Gemensamt plock'),e.created_at from public.egg_baskets b
  join public.egg_logs e on e.user_id=b.user_id and e.date between b.start_day and (now() at time zone 'Europe/Stockholm')::date
  join public.egg_withdrawal_lots w on w.log_id=e.id
  left join public.hens h on h.id=e.hen_id and h.user_id in (select public.get_farm_user_ids(b.user_id))
  left join public.flocks f on f.id=e.flock_id and f.user_id in (select public.get_farm_user_ids(b.user_id))
  where b.user_id=auth.uid()
  order by (w.held is null) desc,e.date desc,e.id;
$$;

create function public.confirm_egg_withdrawal(p_log uuid,p_revision uuid,p_held integer) returns void
language plpgsql security definer set search_path='' as $$
declare e public.egg_logs; w public.egg_withdrawal_lots;
begin
  select * into e from public.egg_logs where id=p_log and user_id=auth.uid() for update;
  if not found then raise exception 'Plocket kunde inte hittas.'; end if;
  perform 1 from public.egg_baskets where user_id=e.user_id for update;
  select * into w from public.egg_withdrawal_lots where log_id=e.id for update;
  if not found or w.kind<>'mixed' or p_held is null or p_held not between 0 and e.count then
    raise exception 'Kontrollera plocket och antalet avskilda ägg.';
  end if;
  if w.previous_revision=p_revision and w.held=p_held then return; end if;
  if w.revision is distinct from p_revision then raise exception 'Plocket har ändrats. Hämta det igen.'; end if;
  update public.egg_withdrawal_lots set held=p_held,previous_revision=revision,revision=gen_random_uuid() where log_id=e.id;
end $$;

revoke all on function public.capture_observed_flock(),public.refresh_egg_withdrawal(uuid),
  public.lock_egg_withdrawal_farm(uuid),public.egg_withdrawal_on_log(),public.egg_withdrawal_on_health(),
  public.my_basket_withdrawals(),public.confirm_egg_withdrawal(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.my_basket_withdrawals(),public.confirm_egg_withdrawal(uuid,uuid,integer) to authenticated;

create or replace function public.basket_totals(p_owner uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  with b as (select * from public.egg_baskets where user_id=p_owner),
  numbers as (
    select b.*,
      plocks.collected, plocks.withheld, plocks.awaiting_review,
      coalesce((select sum(u.eggs) from public.egg_basket_uses u where u.user_id=p_owner and u.used_on>=b.start_day),0) used,
      coalesce((select sum(s.eggs) from public.egg_sales s where s.user_id=p_owner and (s.source_booking_id is null or not exists(select 1 from public.public_egg_sale_bookings original where original.id=s.source_booking_id)) and s.sale_date>=b.start_day and s.sale_date<=(now() at time zone 'Europe/Stockholm')::date),0) manual,
      coalesce((select sum(coalesce(o.basket_eggs,o.packs*l.eggs_per_pack)) from public.public_egg_sale_bookings o join public.public_egg_sale_listings l on l.id=o.listing_id
        where l.user_id=p_owner and o.picked_up_at is null and o.status in ('pending','reserved','confirmed','paid','packed')),0) reserved,
      coalesce((select sum(coalesce(o.basket_eggs,o.packs*l.eggs_per_pack)) from public.public_egg_sale_bookings o join public.public_egg_sale_listings l on l.id=o.listing_id
        where l.user_id=p_owner and (o.picked_up_at is not null or o.status='picked_up') and (coalesce(o.picked_up_at,o.updated_at) at time zone 'Europe/Stockholm')::date>=b.start_day),0) picked
    from b cross join lateral (
      select coalesce(sum(e.count),0) collected,coalesce(sum(w.held),0) withheld,
        coalesce(sum(e.count) filter(where w.log_id is not null and w.held is null),0) awaiting_review
      from public.egg_logs e left join public.egg_withdrawal_lots w on w.log_id=e.id
      where e.user_id=b.user_id and e.date between b.start_day and (now() at time zone 'Europe/Stockholm')::date
    ) plocks
  )
  select (to_jsonb(numbers)-'user_id') || jsonb_build_object('available',opening_eggs+collected-withheld-awaiting_review-used-manual-picked-reserved-household) from numbers;
$$;
