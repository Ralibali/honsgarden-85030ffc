begin;

-- A slot belongs to the owner of its listing. Knowing a public listing UUID
-- must not let another seller add or move pickup times onto that listing.
drop policy if exists "Sellers manage own slots" on public.egg_sale_pickup_slots;
create policy "Sellers manage own slots" on public.egg_sale_pickup_slots
for all to authenticated
using (
  seller_user_id=auth.uid() and exists (
    select 1 from public.public_egg_sale_listings l
    where l.id=listing_id and l.user_id=auth.uid()
  )
)
with check (
  seller_user_id=auth.uid() and exists (
    select 1 from public.public_egg_sale_listings l
    where l.id=listing_id and l.user_id=auth.uid()
  )
);

-- Quarantine inconsistent pre-existing slots without deleting order history.
-- The booking RPC already rejects inactive slots.
update public.egg_sale_pickup_slots s set is_active=false
where not exists (
  select 1 from public.public_egg_sale_listings l
  where l.id=s.listing_id and l.user_id=s.seller_user_id
);

-- Closed physical orders stay closed; payment and refund status remain separate.
CREATE OR REPLACE FUNCTION public.cancel_order_by_token(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tok record;
  v_b record;
  v_updated int;
BEGIN
  IF p_token IS NULL OR length(p_token) < 8 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
  END IF;

  SELECT * INTO v_tok FROM public.egg_sale_booking_tokens
  WHERE token = p_token FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
  END IF;

  SELECT * INTO v_b FROM public.public_egg_sale_bookings
  WHERE id = v_tok.booking_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
  END IF;

  IF v_b.status = 'cancelled' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'already_cancelled');
  END IF;

  IF v_b.status IN ('picked_up', 'no_show', 'refunded') OR v_b.picked_up_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_cancellable');
  END IF;

  UPDATE public.public_egg_sale_bookings
  SET status = 'cancelled',
      cancelled_at = COALESCE(cancelled_at, now())
  WHERE id = v_b.id AND status <> 'cancelled';
  GET DIAGNOSTICS v_updated = ROW_COUNT;

  UPDATE public.egg_sale_booking_tokens
  SET used_at = COALESCE(used_at, now())
  WHERE id = v_tok.id;

  IF v_updated = 0 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'already_cancelled');
  END IF;

  INSERT INTO public.egg_sale_booking_events (booking_id, listing_id, seller_user_id, event_type, old_status, new_status, actor)
  VALUES (v_b.id, v_b.listing_id, v_b.seller_user_id, 'cancelled', v_b.status, 'cancelled', 'customer');

  RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.reschedule_order_by_token(p_token text, p_new_slot_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tok record;
  v_b record;
  v_old_slot record;
  v_new_slot record;
BEGIN
  IF p_token IS NULL OR length(p_token) < 8 OR p_new_slot_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
  END IF;

  SELECT * INTO v_tok FROM public.egg_sale_booking_tokens
  WHERE token = p_token FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
  END IF;

  SELECT * INTO v_b FROM public.public_egg_sale_bookings
  WHERE id = v_tok.booking_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
  END IF;

  IF v_b.status IN ('cancelled', 'picked_up', 'no_show', 'refunded') OR v_b.picked_up_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_reschedulable');
  END IF;

  IF v_b.pickup_slot_id = p_new_slot_id THEN
    RETURN jsonb_build_object('ok', true, 'unchanged', true);
  END IF;

  -- Lås båda tidsluckorna
  SELECT * INTO v_new_slot FROM public.egg_sale_pickup_slots
  WHERE id = p_new_slot_id FOR UPDATE;
  IF NOT FOUND OR v_new_slot.is_active = false OR v_new_slot.listing_id <> v_b.listing_id THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'slot_invalid');
  END IF;

  IF v_new_slot.starts_at <= now() THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'slot_past');
  END IF;

  IF v_new_slot.current_bookings >= v_new_slot.max_bookings THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'slot_full');
  END IF;

  IF v_b.pickup_slot_id IS NOT NULL THEN
    SELECT * INTO v_old_slot FROM public.egg_sale_pickup_slots
    WHERE id = v_b.pickup_slot_id FOR UPDATE;
    IF FOUND THEN
      UPDATE public.egg_sale_pickup_slots
      SET current_bookings = GREATEST(0, current_bookings - 1)
      WHERE id = v_old_slot.id;
    END IF;
  END IF;

  UPDATE public.egg_sale_pickup_slots
  SET current_bookings = current_bookings + 1
  WHERE id = v_new_slot.id;

  -- Uppdatera bokningen – triggern adjust_slot_count_on_booking gör inget
  -- vid pickup_slot_id-byte utan status-byte, så vi har räknat manuellt.
  UPDATE public.public_egg_sale_bookings
  SET pickup_slot_id = v_new_slot.id
  WHERE id = v_b.id;

  INSERT INTO public.egg_sale_booking_events
    (booking_id, listing_id, seller_user_id, event_type, old_status, new_status, actor, metadata)
  VALUES
    (v_b.id, v_b.listing_id, v_b.seller_user_id, 'rescheduled', v_b.status, v_b.status, 'customer',
     jsonb_build_object('old_slot_id', v_b.pickup_slot_id, 'new_slot_id', v_new_slot.id));

  RETURN jsonb_build_object(
    'ok', true,
    'pickup_slot', jsonb_build_object(
      'id', v_new_slot.id,
      'starts_at', v_new_slot.starts_at,
      'ends_at', v_new_slot.ends_at,
      'label', v_new_slot.label
    )
  );
END;
$$;

-- Old email/app clients keep the same parameter and JSON contract, using the
-- same locked status checks, stock adjustment and audit event as the portal.
create or replace function public.cancel_booking_by_token(p_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_tok record;
  result jsonb;
begin
  -- The legacy link is single-use, even if an order was later reopened.
  select used_at into v_tok from public.egg_sale_booking_tokens
  where token=p_token for update;
  if not found then
    return jsonb_build_object('ok',false,'reason','invalid');
  end if;
  if v_tok.used_at is not null then
    return jsonb_build_object('ok',false,'reason','used');
  end if;
  result:=public.cancel_order_by_token(p_token);
  if result->>'reason'='already_cancelled' then
    return jsonb_build_object('ok',false,'reason','used');
  end if;
  return result;
end;
$$;

revoke all on function public.cancel_order_by_token(text),
  public.reschedule_order_by_token(text,uuid),public.cancel_booking_by_token(text)
  from public,anon,authenticated;
grant execute on function public.cancel_order_by_token(text),
  public.reschedule_order_by_token(text,uuid),public.cancel_booking_by_token(text)
  to anon,authenticated;

commit;
