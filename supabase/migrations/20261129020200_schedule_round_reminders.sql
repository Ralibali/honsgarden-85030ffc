-- Old deployments keep their daily schedule until the time-aware sender starts.
create function public.enable_round_reminder_schedule() returns void
language plpgsql security definer set search_path='' as $$
declare job bigint;
begin
 select jobid into job from cron.job where jobname='daily-egg-reminder' and schedule<>'* * * * *';
 if job is not null then
   perform cron.alter_job(job, schedule:='* * * * *',
     command:=$job$select public.invoke_cron_function('daily-egg-reminder','{}'::jsonb,30000)
       where exists(select 1 from public.due_egg_reminders());$job$);
 end if;
end $$;
revoke all on function public.enable_round_reminder_schedule() from public,anon,authenticated;
grant execute on function public.enable_round_reminder_schedule() to service_role;
