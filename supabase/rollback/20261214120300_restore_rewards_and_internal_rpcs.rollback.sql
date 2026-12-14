-- Rollback for 20261214120300_restore_rewards_and_internal_rpcs.sql.
-- Restores grant_premium_days without the reward marker, the protection
-- trigger from 20261214120000, and the previous grants on check_rate_limit and
-- get_farm_member_display_names. Achievement and referral rewards stop
-- reaching the profile again.

CREATE OR REPLACE FUNCTION public.grant_premium_days(_user_id UUID, _days INTEGER)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  current_expires TIMESTAMP WITH TIME ZONE;
  new_expires TIMESTAMP WITH TIME ZONE;
BEGIN
  SELECT premium_expires_at INTO current_expires FROM public.profiles WHERE user_id = _user_id;
  
  -- If already premium and not expired, extend from current expiry
  IF current_expires IS NOT NULL AND current_expires > now() THEN
    new_expires := current_expires + (_days || ' days')::interval;
  ELSE
    new_expires := now() + (_days || ' days')::interval;
  END IF;
  
  UPDATE public.profiles 
  SET subscription_status = 'premium', premium_expires_at = new_expires
  WHERE user_id = _user_id;
END;
$$;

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

GRANT EXECUTE ON FUNCTION public.check_rate_limit(uuid, text, integer, integer) TO PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_farm_member_display_names(_uid uuid)
RETURNS TABLE(user_id uuid, display_name text)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.user_id, p.display_name
  FROM public.profiles p
  WHERE p.user_id IN (SELECT get_farm_user_ids(_uid))
    AND p.user_id != _uid
$$;

GRANT EXECUTE ON FUNCTION public.get_farm_member_display_names(uuid) TO PUBLIC, anon;
