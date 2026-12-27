-- Run before reverting hatching_v2. Only functions are removed: corrected
-- batches, results and removed photos keep the values people chose.
begin;
drop function public.update_hatch(uuid,timestamptz,text,text,integer,date,text,text,uuid);
drop function public.correct_hatch_outcome(uuid,integer,date,boolean,integer,date);
drop function public.reopen_hatch(uuid,integer,date);
drop function public.remove_hatch_photo(uuid);
drop function public.hatch_chick_is_blank(uuid);
commit;
