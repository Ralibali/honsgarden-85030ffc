-- =============================================================================
-- Permission tests for premium, rewards and internal functions.
-- Run only against an isolated test database (tests/db/isolated/run.sh).
-- Every deviation raises an exception, so psql exits with an error code.
-- Everything runs in one transaction and is rolled back.
-- =============================================================================

BEGIN;

-- Signup still creates a profile with the 7-day trial. Auth inserts users
-- without a JWT, as the signup trigger expects.
DO $$
BEGIN
  INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at, aud, role, created_at)
  VALUES
    ('51111111-1111-4111-8111-111111111111', 'member@test.local', '', now(), 'authenticated', 'authenticated', now()),
    ('52222222-2222-4222-8222-222222222222', 'admin@test.local', '', now(), 'authenticated', 'authenticated', now()),
    ('53333333-3333-4333-8333-333333333333', 'other@test.local', '', now(), 'authenticated', 'authenticated', now() - interval '60 days');
  INSERT INTO public.user_roles (user_id, role) VALUES ('52222222-2222-4222-8222-222222222222', 'admin');

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = '51111111-1111-4111-8111-111111111111'
      AND subscription_status = 'premium'
      AND premium_expires_at BETWEEN now() + interval '6 days' AND now() + interval '8 days'
  ) THEN
    RAISE EXCEPTION 'FAIL: signup did not create a profile with the 7-day trial';
  END IF;

  -- Start the tests from a free account.
  ALTER TABLE public.profiles DISABLE TRIGGER USER;
  UPDATE public.profiles SET subscription_status = 'free', premium_expires_at = NULL
  WHERE user_id IN ('51111111-1111-4111-8111-111111111111', '53333333-3333-4333-8333-333333333333');
  ALTER TABLE public.profiles ENABLE TRIGGER USER;
END $$;

-- Grants: functions that change premium or read other users' data are not
-- callable from the API roles.
DO $$
DECLARE
  item record;
BEGIN
  FOR item IN
    SELECT * FROM (VALUES
      ('anon',          'public.grant_premium_days(uuid,integer)',                false),
      ('authenticated', 'public.grant_premium_days(uuid,integer)',                false),
      ('anon',          'public.set_lifetime_premium(uuid,boolean)',              false),
      ('authenticated', 'public.set_lifetime_premium(uuid,boolean)',              false),
      ('anon',          'public.grant_referral_reward_for_referred(uuid)',        false),
      ('authenticated', 'public.grant_referral_reward_for_referred(uuid)',        false),
      ('anon',          'public.check_rate_limit(uuid,text,integer,integer)',     false),
      ('authenticated', 'public.check_rate_limit(uuid,text,integer,integer)',     false),
      ('anon',          'public.achievement_progress(uuid,text)',                 false),
      ('authenticated', 'public.achievement_progress(uuid,text)',                 false),
      ('anon',          'public.achievement_rule(text)',                          false),
      ('authenticated', 'public.achievement_rule(text)',                          false),
      ('anon',          'public.claim_achievement_reward(text,text)',             false),
      ('authenticated', 'public.claim_achievement_reward(text,text)',             true),
      ('anon',          'public.admin_set_premium(uuid,text,integer)',            false),
      ('authenticated', 'public.admin_set_premium(uuid,text,integer)',            true),
      ('anon',          'public.get_farm_member_display_names(uuid)',             false),
      ('authenticated', 'public.get_farm_member_display_names(uuid)',             true),
      ('service_role',  'public.grant_premium_days(uuid,integer)',                true),
      ('service_role',  'public.check_rate_limit(uuid,text,integer,integer)',     true)
    ) AS t(role_name, signature, allowed)
  LOOP
    IF has_function_privilege(item.role_name, item.signature, 'execute') IS DISTINCT FROM item.allowed THEN
      RAISE EXCEPTION 'FAIL: % execute on % should be %', item.role_name, item.signature, item.allowed;
    END IF;
  END LOOP;

  IF has_schema_privilege('anon', 'migration_backup', 'usage')
     OR has_schema_privilege('authenticated', 'migration_backup', 'usage') THEN
    RAISE EXCEPTION 'FAIL: API roles can use the migration_backup schema';
  END IF;
END $$;

-- A member cannot give themselves premium by writing the profile directly.
-- Actions run as the member; checks run as the owner, so RLS cannot hide a
-- change from the check.
SET LOCAL request.jwt.claim.sub = '51111111-1111-4111-8111-111111111111';
SET LOCAL request.jwt.claim.role = 'authenticated';
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  BEGIN
    UPDATE public.profiles
    SET subscription_status = 'premium', premium_expires_at = now() + interval '1 year', is_lifetime_premium = true
    WHERE user_id = auth.uid();
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    PERFORM public.admin_set_premium(auth.uid(), 'lifetime', NULL);
    RAISE EXCEPTION 'FAIL: non-admin called admin_set_premium';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM LIKE 'FAIL:%' THEN RAISE; END IF;
  WHEN insufficient_privilege THEN NULL;
  END;

  IF EXISTS (SELECT 1 FROM public.get_farm_member_display_names('53333333-3333-4333-8333-333333333333')) THEN
    RAISE EXCEPTION 'FAIL: farm member names returned for another user';
  END IF;

  IF public.process_referral('NOSUCHCODE', '53333333-3333-4333-8333-333333333333') THEN
    RAISE EXCEPTION 'FAIL: process_referral accepted another account';
  END IF;
END $$;

RESET ROLE;
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = '51111111-1111-4111-8111-111111111111'
      AND (subscription_status = 'premium' OR premium_expires_at IS NOT NULL OR is_lifetime_premium)
  ) THEN
    RAISE EXCEPTION 'FAIL: member changed their own subscription fields';
  END IF;
END $$;

-- Achievements: nothing for an unearned claim, the rule tier when earned.
SET LOCAL ROLE authenticated;
DO $$
DECLARE
  result jsonb;
BEGIN
  result := public.claim_achievement_reward('first-egg', 'diamond');
  IF (result ->> 'eligible')::boolean OR (result ->> 'inserted')::boolean THEN
    RAISE EXCEPTION 'FAIL: unearned achievement was recorded: %', result;
  END IF;

  INSERT INTO public.egg_logs (user_id, date, count) VALUES (auth.uid(), current_date, 1);
  result := public.claim_achievement_reward('first-egg', 'diamond');
  IF result <> '{"inserted": true, "granted_days": 1, "eligible": true}'::jsonb THEN
    RAISE EXCEPTION 'FAIL: earned achievement returned %', result;
  END IF;
END $$;

RESET ROLE;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = '51111111-1111-4111-8111-111111111111' AND subscription_status = 'premium'
      AND premium_expires_at BETWEEN now() + interval '23 hours' AND now() + interval '25 hours'
  ) THEN
    RAISE EXCEPTION 'FAIL: achievement reward did not reach the profile';
  END IF;
END $$;

-- An admin can still grant and remove premium.
SET LOCAL request.jwt.claim.sub = '52222222-2222-4222-8222-222222222222';
SET LOCAL ROLE authenticated;
DO $$ BEGIN PERFORM public.admin_set_premium('53333333-3333-4333-8333-333333333333', 'days', 30); END $$;
RESET ROLE;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = '53333333-3333-4333-8333-333333333333' AND subscription_status = 'premium'
      AND premium_expires_at > now() + interval '29 days'
  ) THEN
    RAISE EXCEPTION 'FAIL: admin could not grant premium';
  END IF;
END $$;
SET LOCAL ROLE authenticated;
DO $$ BEGIN PERFORM public.admin_set_premium('53333333-3333-4333-8333-333333333333', 'free', NULL); END $$;
RESET ROLE;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = '53333333-3333-4333-8333-333333333333' AND subscription_status = 'free'
  ) THEN
    RAISE EXCEPTION 'FAIL: admin could not remove premium';
  END IF;
END $$;

-- Storage: both user image buckets are limited, and the earlier settings are kept for the rollback.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM storage.buckets
    WHERE id IN ('egg-sale-images', 'hen-photos')
      AND (file_size_limit IS DISTINCT FROM 5242880 OR NOT allowed_mime_types @> ARRAY['image/jpeg'] OR allowed_mime_types @> ARRAY['image/svg+xml'])
  ) OR (SELECT count(*) FROM storage.buckets WHERE id IN ('egg-sale-images', 'hen-photos')) <> 2 THEN
    RAISE EXCEPTION 'FAIL: image bucket limits are missing';
  END IF;
  IF (SELECT count(*) FROM migration_backup.storage_bucket_settings WHERE migration = '20261214230200') <> 2 THEN
    RAISE EXCEPTION 'FAIL: bucket settings were not saved before the change';
  END IF;
END $$;

ROLLBACK;
