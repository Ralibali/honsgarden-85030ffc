-- Close the paths that let anyone grant premium without paying.
--
-- 1. grant_premium_days, set_lifetime_premium and
--    grant_referral_reward_for_referred are SECURITY DEFINER and had no caller
--    check, and nothing revoked EXECUTE. Anyone with the public anon key could
--    call them through the API. Only internal SECURITY DEFINER code (signup,
--    achievements, referrals) and the service role may call them now.
-- 2. protect_subscription_fields let a change through whenever auth.uid() was
--    NULL. That branch is meant for the signup trigger, but an anonymous API
--    request has no uid either, so grant_premium_days called with only the
--    anon key gave a never-paid account up to 100 years of premium.
-- 3. The admin panel called those functions straight from the browser. It now
--    calls admin_set_premium, which checks the admin role first.
-- 4. process_referral trusted the user id it was given. It now only accepts
--    the caller's own, recently created account.

-- 1. Internal only ----------------------------------------------------------
REVOKE ALL ON FUNCTION public.grant_premium_days(uuid, integer),
  public.set_lifetime_premium(uuid, boolean),
  public.grant_referral_reward_for_referred(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.grant_premium_days(uuid, integer),
  public.set_lifetime_premium(uuid, boolean),
  public.grant_referral_reward_for_referred(uuid)
  TO service_role;

-- 2. Signup branch must not match API requests -------------------------------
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

-- 3. Admin entry point -------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_set_premium(_user_id uuid, _mode text, _days integer DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Endast administratörer kan ändra premium.' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = _user_id) THEN
    RAISE EXCEPTION 'Användaren finns inte.' USING ERRCODE = 'P0002';
  END IF;

  IF _mode = 'free' THEN
    UPDATE public.profiles
    SET is_lifetime_premium = false,
        subscription_status = 'free',
        premium_expires_at = NULL
    WHERE user_id = _user_id;
  ELSIF _mode = 'lifetime' THEN
    PERFORM public.set_lifetime_premium(_user_id, true);
  ELSIF _mode = 'days' THEN
    IF _days IS NULL OR _days NOT BETWEEN 1 AND 3650 THEN
      RAISE EXCEPTION 'Ange mellan 1 och 3650 dagar.' USING ERRCODE = '22023';
    END IF;
    PERFORM public.set_lifetime_premium(_user_id, false);
    PERFORM public.grant_premium_days(_user_id, _days);
  ELSE
    RAISE EXCEPTION 'Okänt läge: %', _mode USING ERRCODE = '22023';
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_set_premium(uuid, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_premium(uuid, text, integer) TO authenticated, service_role;

-- 4. Referrals only for the caller's own new account -----------------------
CREATE OR REPLACE FUNCTION public.process_referral(_referral_code text, _new_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  referrer_id uuid;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role'
     AND (auth.uid() IS NULL OR auth.uid() <> _new_user_id) THEN
    RETURN false;
  END IF;
  -- The signup screen calls this right after registration.
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = _new_user_id AND created_at > now() - interval '24 hours'
  ) THEN
    RETURN false;
  END IF;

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

REVOKE ALL ON FUNCTION public.process_referral(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.process_referral(text, uuid) TO authenticated, service_role;
