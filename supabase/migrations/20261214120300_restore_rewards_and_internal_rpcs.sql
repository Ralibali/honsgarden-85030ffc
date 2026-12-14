-- Restore achievement and referral rewards, and close two more RPCs.
--
-- 1. claim_achievement_reward and the first-egg referral reward call
--    grant_premium_days inside a request that carries the user's own JWT.
--    protect_subscription_fields then reverted the change, so these rewards
--    have never reached the profile. grant_premium_days now marks its own
--    update with a transaction-local setting, and the trigger accepts
--    subscription changes that carry it. Since 20261214120000 only the service
--    role and other SECURITY DEFINER functions can call grant_premium_days, and
--    a PostgREST request cannot set the setting itself.
-- 2. check_rate_limit counted requests for any user id it was given. Only the
--    edge functions (service role) call it, so nobody else may.
-- 3. get_farm_member_display_names returned the farm members of any user id.
--    It now answers only for the caller.
--
-- Rollback: 20261214120300_restore_rewards_and_internal_rpcs.rollback.sql
-- in supabase/rollback/.

-- 1. Trusted premium grants -------------------------------------------------
CREATE OR REPLACE FUNCTION public.grant_premium_days(_user_id uuid, _days integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  current_expires timestamp with time zone;
  new_expires timestamp with time zone;
BEGIN
  IF _days IS NULL OR _days < 1 THEN
    RAISE EXCEPTION 'grant_premium_days needs a positive number of days' USING ERRCODE = '22023';
  END IF;

  SELECT premium_expires_at INTO current_expires FROM public.profiles WHERE user_id = _user_id;

  -- If already premium and not expired, extend from current expiry
  IF current_expires IS NOT NULL AND current_expires > now() THEN
    new_expires := current_expires + (_days || ' days')::interval;
  ELSE
    new_expires := now() + (_days || ' days')::interval;
  END IF;

  PERFORM set_config('honsgarden.premium_grant', 'on', true);
  UPDATE public.profiles
  SET subscription_status = 'premium', premium_expires_at = new_expires
  WHERE user_id = _user_id;
  PERFORM set_config('honsgarden.premium_grant', '', true);
END;
$function$;

REVOKE ALL ON FUNCTION public.grant_premium_days(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.grant_premium_days(uuid, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.protect_subscription_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.role() = 'service_role' OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;

  -- Update made by grant_premium_days, which only internal code may call.
  -- It may extend premium, nothing else.
  IF coalesce(current_setting('honsgarden.premium_grant', true), '') = 'on' THEN
    NEW.referral_code := OLD.referral_code;
    NEW.stripe_customer_id := OLD.stripe_customer_id;
    NEW.is_lifetime_premium := OLD.is_lifetime_premium;
    RETURN NEW;
  END IF;

  -- Auth trigger (no JWT): allow first-time local trial onto a never-paid row.
  -- API requests always carry a role, anonymous ones included.
  IF auth.uid() IS NULL
     AND coalesce(auth.role(), '') NOT IN ('anon', 'authenticated')
     AND coalesce(OLD.is_lifetime_premium, false) = false
     AND OLD.stripe_customer_id IS NULL
     AND NEW.subscription_status = 'premium'
     AND NEW.premium_expires_at IS NOT NULL
     AND NEW.premium_expires_at > now()
  THEN
    NEW.referral_code := OLD.referral_code;
    NEW.stripe_customer_id := OLD.stripe_customer_id;
    NEW.is_lifetime_premium := false;
    RETURN NEW;
  END IF;

  NEW.subscription_status := OLD.subscription_status;
  NEW.is_lifetime_premium := OLD.is_lifetime_premium;
  NEW.premium_expires_at := OLD.premium_expires_at;
  NEW.referral_code := OLD.referral_code;
  NEW.stripe_customer_id := OLD.stripe_customer_id;

  RETURN NEW;
END;
$function$;

-- 2. Rate limit counter: edge functions only ---------------------------------
REVOKE ALL ON FUNCTION public.check_rate_limit(uuid, text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(uuid, text, integer, integer) TO service_role;

-- 3. Farm member names: only for the caller -----------------------------------
CREATE OR REPLACE FUNCTION public.get_farm_member_display_names(_uid uuid)
RETURNS TABLE(user_id uuid, display_name text)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.user_id, p.display_name
  FROM public.profiles p
  WHERE (_uid = auth.uid() OR auth.role() = 'service_role')
    AND p.user_id IN (SELECT get_farm_user_ids(_uid))
    AND p.user_id != _uid
$$;

REVOKE ALL ON FUNCTION public.get_farm_member_display_names(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_farm_member_display_names(uuid) TO authenticated, service_role;
