alter table public.hens add column shell_color text
  check(shell_color in ('white','cream','beige','light_brown','brown','dark_brown','green','olive','blue','pink','other'));
alter table public.egg_logs add column shell_colors jsonb;

create function public.validate_egg_shell_colors() returns trigger language plpgsql set search_path='' as $$
declare shade text; qty jsonb; total numeric:=0;
begin
  if tg_op='INSERT' and new.shell_colors is null and new.hen_id is not null and new.count>0 then
    select h.shell_color into shade from public.hens h where h.id=new.hen_id
      and h.user_id in(select public.get_farm_user_ids(new.user_id));
    if shade is not null then new.shell_colors:=jsonb_build_object(shade,new.count); end if;
  end if;
  if new.shell_colors is null or new.shell_colors='{}'::jsonb then return new; end if;
  if jsonb_typeof(new.shell_colors)<>'object' then raise exception 'Ogiltig färgfördelning.'; end if;
  if tg_op='UPDATE' and new.count<>old.count and new.shell_colors=old.shell_colors then
    if new.count=0 then new.shell_colors:='{}';return new; end if;
    if (select count(*) from jsonb_object_keys(new.shell_colors))=1 then
      select jsonb_object_keys(new.shell_colors) into shade;
      new.shell_colors:=jsonb_build_object(shade,new.count);
    end if;
  end if;
  for shade,qty in select * from jsonb_each(new.shell_colors) loop
    if shade not in ('white','cream','beige','light_brown','brown','dark_brown','green','olive','blue','pink','other','unknown')
      or jsonb_typeof(qty)<>'number' or qty::text !~ '^[1-9][0-9]*$' then raise exception 'Ogiltigt antal eller okänd äggfärg.'; end if;
    total:=total+qty::text::numeric;
  end loop;
  if total is distinct from new.count::numeric then raise exception 'Rätta antalet per färg i Äggboken.'; end if;
  return new;
end $$;
create trigger validate_egg_shell_colors before insert or update of count,shell_colors on public.egg_logs
for each row execute function public.validate_egg_shell_colors();
