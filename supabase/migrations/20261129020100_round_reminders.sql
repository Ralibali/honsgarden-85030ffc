create table public.egg_reminder_dispatch (
 user_id uuid primary key references auth.users(id) on delete cascade,
 sent_day date not null
);
alter table public.egg_reminder_dispatch enable row level security;
revoke all on public.egg_reminder_dispatch from public,anon,authenticated;
create function public.due_egg_reminders() returns table(user_id uuid,email text,display_name text)
language sql stable security definer set search_path='' as $$
 with local_clock as (select now() at time zone 'Europe/Stockholm' as t)
 select p.user_id,p.email,p.display_name from public.profiles p
 left join public.reminder_settings r on r.user_id=p.user_id
 cross join local_clock c
 where p.email is not null and coalesce(r.enabled,true) and coalesce(r.evening_reminder,true)
 and c.t >= c.t::date + coalesce(r.evening_time,time '18:00')
 and c.t < c.t::date + coalesce(r.evening_time,time '18:00') + interval '15 minutes'
 and exists(select 1 from public.hens h where h.is_active and h.user_id in(select public.get_farm_user_ids(p.user_id)))
 and not exists(select 1 from public.egg_logs e where e.date=c.t::date and e.user_id in(select public.get_farm_user_ids(p.user_id)))
 and not exists(select 1 from public.egg_reminder_dispatch d where d.user_id=p.user_id and d.sent_day=c.t::date)
$$;
create function public.claim_egg_reminder(p_user uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'Europe/Stockholm')::date;
begin
 if exists(select 1 from public.egg_logs where user_id in(select public.get_farm_user_ids(p_user)) and date=today) then return false; end if;
 insert into public.egg_reminder_dispatch values(p_user,today) on conflict(user_id) do update set sent_day=excluded.sent_day
 where egg_reminder_dispatch.sent_day<excluded.sent_day;
 return found;
end $$;
revoke all on function public.due_egg_reminders(),public.claim_egg_reminder(uuid) from public,anon,authenticated;
grant execute on function public.due_egg_reminders(),public.claim_egg_reminder(uuid) to service_role;
