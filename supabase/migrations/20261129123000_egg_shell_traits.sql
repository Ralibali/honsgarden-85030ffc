alter table public.egg_logs add column shell_traits jsonb;

-- Counts in each color group are disjoint: bloom only, speckled only, or both.
-- The colors trigger runs first and may supply the hen's usual shell color.
create function public.validate_egg_shell_traits()
returns trigger language plpgsql set search_path = '' as $$
declare
  shade text;
  marks jsonb;
  trait text;
  quantity jsonb;
  marked numeric;
begin
  if new.shell_traits is null or new.shell_traits = '{}'::jsonb then
    new.shell_traits := null;
    return new;
  end if;
  if jsonb_typeof(new.shell_traits) <> 'object' then
    raise exception 'Ogiltiga skalegenskaper.' using errcode = '23514';
  end if;
  for shade, marks in select * from jsonb_each(new.shell_traits) loop
    if not coalesce(new.shell_colors ? shade, false)
       or jsonb_typeof(marks) <> 'object' or marks = '{}'::jsonb then
      raise exception 'Ange skalegenskaper för en färg som ingår i plocket.' using errcode = '23514';
    end if;
    marked := 0;
    for trait, quantity in select * from jsonb_each(marks) loop
      if trait not in ('bloom', 'speckled', 'both') or jsonb_typeof(quantity) <> 'number'
         or quantity::text !~ '^[1-9][0-9]*$' then
        raise exception 'Ogiltigt antal eller okänd skalegenskap.' using errcode = '23514';
      end if;
      marked := marked + quantity::text::numeric;
    end loop;
    if marked > (new.shell_colors ->> shade)::numeric then
      raise exception 'Fler ägg har markerats än det finns av färgen. Rätta skalegenskaperna i Äggboken.' using errcode = '23514';
    end if;
  end loop;
  return new;
end;
$$;

create trigger validate_egg_shell_traits
before insert or update of count, shell_colors, shell_traits on public.egg_logs
for each row execute function public.validate_egg_shell_traits();
