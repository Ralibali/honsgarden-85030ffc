-- Rollback for 20261214120000_lock_premium_grants.sql.
-- Restores the previous protect_subscription_fields and process_referral and
-- removes admin_set_premium. Deploy the previous frontend first, or the admin
-- panel loses its premium buttons.
--
-- The EXECUTE revokes are NOT undone here: granting grant_premium_days,
-- set_lifetime_premium and grant_referral_reward_for_referred back to anon
-- reopens free premium for anyone with the public key. If the previous admin
-- panel must work again, grant them to authenticated only, knowingly:
--   GRANT EXECUTE ON FUNCTION public.grant_premium_days(uuid, integer),
--     public.set_lifetime_premium(uuid, boolean) TO authenticated;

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
  IF auth.uid() IS NULL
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

CREATE OR REPLACE FUNCTION public.process_referral(_referral_code text, _new_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  referrer_id uuid;
BEGIN
  SELECT user_id INTO referrer_id FROM public.profiles WHERE referral_code = upper(_referral_code);
  IF referrer_id IS NULL THEN RETURN false; END IF;
  IF referrer_id = _new_user_id THEN RETURN false; END IF;
  IF EXISTS (SELECT 1 FROM public.referrals WHERE referred_user_id = _new_user_id) THEN RETURN false; END IF;

  INSERT INTO public.referrals (referrer_user_id, referred_user_id, rewarded)
    VALUES (referrer_id, _new_user_id, false);

  UPDATE public.profiles SET referred_by = upper(_referral_code) WHERE user_id = _new_user_id;

  RETURN true;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.process_referral(text, uuid) TO anon;
DROP FUNCTION IF EXISTS public.admin_set_premium(uuid, text, integer);
