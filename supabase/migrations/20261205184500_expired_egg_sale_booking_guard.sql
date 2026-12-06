begin;

-- Enforce the listing expiry at the shared INSERT boundary, before any booking
-- can reserve stock or a pickup slot. Existing orders and idempotent retries remain valid.
create or replace function public.price_and_reserve_egg_order() returns trigger
language plpgsql security definer set search_path='' as $$
declare l public.public_egg_sale_listings; slot public.egg_sale_pickup_slots; reserved bigint; price numeric; tier jsonb; min_qty numeric; max_qty numeric; best_min numeric:=0;
begin
 select * into l from public.public_egg_sale_listings where id=new.listing_id for update;
 if not found or not l.is_active or coalesce(l.sold_out_manually,false) then raise exception 'Säljsidan kan inte ta emot bokningar just nu.';end if;
 if l.expires_at is not null and l.expires_at<=now() then raise exception 'Säljsidan har gått ut.';end if;
 if new.packs is null or new.packs<1 or new.packs>1000 then raise exception 'Ange ett helt antal kartor mellan 1 och 1 000.';end if;
 select coalesce(sum(packs),0) into reserved from public.public_egg_sale_bookings where listing_id=l.id and status<>'cancelled';
 if new.packs>coalesce(l.packs_available,0)-reserved then raise exception 'Det finns inte så många kartor kvar. Uppdatera sidan och försök igen.';end if;
 if new.pickup_slot_id is not null then
  select * into slot from public.egg_sale_pickup_slots where id=new.pickup_slot_id for update;
  if not found or slot.listing_id<>l.id or not slot.is_active or slot.starts_at<=now() or slot.current_bookings>=slot.max_bookings then raise exception 'Hämtningstiden är inte längre ledig. Välj en annan tid.';end if;
 elsif exists(select 1 from public.egg_sale_pickup_slots where listing_id=l.id and is_active and starts_at>now()) then
  raise exception 'Välj en hämtningstid.';
 end if;
 price:=l.price_per_pack;
 for tier in select value from jsonb_array_elements(case when jsonb_typeof(l.price_tiers)='array' then l.price_tiers else '[]'::jsonb end) loop
  if coalesce(tier->>'min_qty','')~'^[0-9]+$' and coalesce(tier->>'price_per_pack','')~'^[0-9]+([.][0-9]+)?$' then
   min_qty:=(tier->>'min_qty')::numeric;
   max_qty:=case when coalesce(tier->>'max_qty','')~'^[0-9]+$' then (tier->>'max_qty')::numeric else null end;
   if min_qty>=1 and new.packs>=min_qty and (max_qty is null or new.packs<=max_qty) and min_qty>=best_min and (tier->>'price_per_pack')::numeric>0 then
    price:=(tier->>'price_per_pack')::numeric;best_min:=min_qty;
   end if;
  end if;
 end loop;
 if price is null or price<0 or price>1000000 then raise exception 'Priset kunde inte bekräftas. Kontakta säljaren.';end if;
 new.seller_user_id:=l.user_id;
 new.unit_price_sek:=round(price,2);new.total_price_sek:=round(new.packs*new.unit_price_sek,2);new.eggs_per_pack_snapshot:=l.eggs_per_pack;
 return new;
end;$$;

commit;
