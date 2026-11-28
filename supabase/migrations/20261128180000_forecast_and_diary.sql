-- Only a deliberately tagged diary entry appears on the production chart.
alter table public.health_logs add column chart_event text
  check (chart_event is null or (type is not distinct from 'diary' and chart_event in ('feed','arrival','moult','other')));

create index egg_logs_owner_day on public.egg_logs(user_id,date);

create table public.egg_forecast_snapshots (
  user_id uuid not null references auth.users(id) on delete cascade,
  members uuid[] not null,
  issued_on date not null,
  estimate bigint not null,
  low bigint not null,
  high bigint not null,
  primary key(user_id,members,issued_on)
);
alter table public.egg_forecast_snapshots enable row level security;
revoke all on public.egg_forecast_snapshots from public,anon,authenticated;

create function public.egg_forecast_report() returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  viewer uuid := auth.uid();
  today date := (now() at time zone 'Europe/Stockholm')::date;
  scope uuid[];
  history jsonb;
  n integer; recent integer;
  slope numeric; intercept numeric; avg_day numeric; spread numeric;
  week_total bigint; month_total bigint; lo bigint; hi bigint;
  score jsonb; goal jsonb;
begin
  if viewer is null then raise exception 'Logga in för att läsa prognosen.'; end if;
  select array(select distinct id from public.get_farm_user_ids(viewer) id order by id) into scope;

  with days as (
    select e.date, sum(e.count)::numeric eggs from public.egg_logs e
    where e.user_id=any(scope) and e.date between today-27 and today and e.count is not null group by e.date
  )
  select coalesce(jsonb_object_agg(date::text,eggs),'{}'), count(*), count(*) filter(where date>=today-6),
    avg(eggs), regr_slope(eggs,date-today), regr_intercept(eggs,date-today)
    into history,n,recent,avg_day,slope,intercept from days;

  if n>=14 and recent>=3 then
    select round(sum(greatest(0,intercept+slope*i)) filter(where i<=7)),
      round(sum(greatest(0,intercept+slope*i))) into week_total,month_total from generate_series(1,30) i;
    select sqrt(sum(power(d.value::numeric-intercept-slope*(d.key::date-today),2))/(n-2))*sqrt(7::numeric)
      into spread from jsonb_each_text(history) d;
    lo:=greatest(0,floor(week_total-spread)); hi:=ceil(week_total+spread);
    insert into public.egg_forecast_snapshots(user_id,members,issued_on,estimate,low,high)
      values(viewer,scope,today,week_total,lo,hi)
      on conflict(user_id,members,issued_on) do update set
        estimate=excluded.estimate,low=excluded.low,high=excluded.high
      where (egg_forecast_snapshots.estimate,egg_forecast_snapshots.low,egg_forecast_snapshots.high)
        is distinct from (excluded.estimate,excluded.low,excluded.high);
  end if;

  -- One aggregation of actual days, including explicit zeroes. Compare only a
  -- genuine earlier issue for the same membership and seven fully elapsed days.
  with daily as materialized (
    select e.date,sum(e.count) eggs from public.egg_logs e where e.user_id=any(scope)
      and e.date between today-90 and today and e.count is not null group by e.date
  ), candidates as (
    select s.issued_on,s.estimate,s.low,s.high,count(d.date) recorded,sum(d.eggs) actual
    from public.egg_forecast_snapshots s left join daily d on d.date between s.issued_on+1 and s.issued_on+7
    where s.user_id=viewer and s.members=scope and s.issued_on between today-90 and today
    group by s.issued_on,s.estimate,s.low,s.high
  )
  select jsonb_build_object('start',issued_on+1,'end',issued_on+7,'estimate',estimate,'low',low,'high',high,
    'recorded',recorded,'actual',case when issued_on+7<today and recorded=7 then actual end)
    into score from candidates order by (issued_on+7<today and recorded=7) desc,(issued_on+7<today) desc,
    case when issued_on+7<today then issued_on end desc,issued_on asc limit 1;

  select jsonb_build_object('target',g.target_count,'period',g.period,'progress',
    (select coalesce(sum(e.count),0) from public.egg_logs e where e.user_id=any(scope) and e.date between
      date_trunc(case g.period when 'weekly' then 'week' when 'yearly' then 'year' else 'month' end,today::timestamp)::date and today))
    into goal from public.egg_goals g where g.user_id=any(scope) and g.is_active and g.target_count>0 order by g.id limit 1;

  return jsonb_build_object('today',today,'days',history,'recorded',n,'recent',recent,'average',avg_day,
    'slope',slope,'intercept',intercept,'week',week_total,'month',month_total,'low',lo,'high',hi,'score',score,'goal',goal);
end $$;
revoke all on function public.egg_forecast_report() from public,anon,authenticated;
grant execute on function public.egg_forecast_report() to authenticated;
