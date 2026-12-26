-- Achievement rewards: the database decides who has earned what.
--
-- claim_achievement_reward used to accept any achievement id and tier from
-- the app, so a direct API call could collect up to 7 premium days without
-- earning anything. The function now ignores the tier it is sent and checks
-- the requirement itself, against the same farm-wide data the app shows:
-- egg logs, hens, feed records, transactions and daily chores of every
-- account returned by get_farm_user_ids. The rules below must match
-- buildAchievements in src/components/Achievements.tsx; a test compares them.
--
-- Rewards already granted are kept. A claim that is not yet earned returns
-- eligible = false and records nothing, so the app can claim again later.
-- Rollback: supabase/rollback/20261214230400_server_checked_achievement_rewards.rollback.sql

CREATE OR REPLACE FUNCTION public.achievement_rule(_achievement_id text)
RETURNS TABLE (tier text, metric text, target integer)
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $$
  SELECT r.tier, r.metric, r.target
  FROM (VALUES
    ('first-egg',         'bronze',  'total_eggs',        1),
    ('dozen',             'bronze',  'total_eggs',        12),
    ('hundred-eggs',      'silver',  'total_eggs',        100),
    ('five-hundred',      'gold',    'total_eggs',        500),
    ('thousand-eggs',     'diamond', 'total_eggs',        1000),
    ('streak-7',          'bronze',  'streak',            7),
    ('streak-30',         'gold',    'streak',            30),
    ('streak-100',        'diamond', 'streak',            100),
    ('first-hen',         'bronze',  'active_hens',       1),
    ('flock-5',           'silver',  'active_hens',       5),
    ('flock-10',          'gold',    'active_hens',       10),
    ('dedicated',         'gold',    'egg_days',          60),
    ('tracker',           'silver',  'hens_with_eggs',    5),
    ('weekend-warrior',   'silver',  'weekend_egg_days',  20),
    ('super-day',         'silver',  'best_day',          10),
    ('collector',         'gold',    'total_hens',        15),
    ('first-feed',        'bronze',  'feed_records',      1),
    ('feed-tracker',      'silver',  'feed_records',      10),
    ('first-transaction', 'bronze',  'transactions',      1),
    ('finance-pro',       'silver',  'transactions',      20),
    ('first-chore',       'bronze',  'daily_chores',      1)
  ) AS r(id, tier, metric, target)
  WHERE r.id = _achievement_id
$$;

-- Logged days count even with 0 eggs, as in the app. The app counts from the
-- user's local date; the server allows the latest log to be up to one day
-- ahead of or behind its own date so that time zones do not break a streak.
CREATE OR REPLACE FUNCTION public.achievement_progress(_uid uuid, _metric text)
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  owners uuid[] := ARRAY(SELECT public.get_farm_user_ids(_uid));
  result integer := 0;
  latest date;
BEGIN
  CASE _metric
    WHEN 'total_eggs' THEN
      SELECT coalesce(sum(greatest(count, 0)), 0) INTO result FROM egg_logs WHERE user_id = ANY (owners);
    WHEN 'egg_days' THEN
      SELECT count(DISTINCT date) INTO result FROM egg_logs WHERE user_id = ANY (owners) AND count > 0;
    WHEN 'weekend_egg_days' THEN
      SELECT count(DISTINCT date) INTO result FROM egg_logs
      WHERE user_id = ANY (owners) AND count > 0 AND extract(isodow FROM date) IN (6, 7);
    WHEN 'best_day' THEN
      SELECT coalesce(max(day_total), 0) INTO result FROM (
        SELECT sum(count) AS day_total FROM egg_logs WHERE user_id = ANY (owners) GROUP BY date
      ) days;
    WHEN 'hens_with_eggs' THEN
      SELECT count(DISTINCT hen_id) INTO result FROM egg_logs WHERE user_id = ANY (owners) AND hen_id IS NOT NULL;
    WHEN 'streak' THEN
      SELECT max(date) INTO latest FROM egg_logs
      WHERE user_id = ANY (owners) AND count >= 0 AND date <= current_date + 1;
      IF latest IS NULL OR latest < current_date - 1 THEN
        RETURN 0;
      END IF;
      WITH days AS (
        SELECT DISTINCT date FROM egg_logs
        WHERE user_id = ANY (owners) AND count >= 0 AND date <= latest
      ), numbered AS (
        SELECT date, latest - date AS ago, row_number() OVER (ORDER BY date DESC) - 1 AS position
        FROM days
      )
      SELECT count(*) INTO result FROM numbered WHERE ago = position;
    WHEN 'active_hens' THEN
      SELECT count(*) INTO result FROM hens WHERE user_id = ANY (owners) AND is_active;
    WHEN 'total_hens' THEN
      SELECT count(*) INTO result FROM hens WHERE user_id = ANY (owners);
    WHEN 'feed_records' THEN
      SELECT count(*) INTO result FROM feed_records WHERE user_id = ANY (owners);
    WHEN 'transactions' THEN
      SELECT count(*) INTO result FROM transactions WHERE user_id = ANY (owners);
    WHEN 'daily_chores' THEN
      SELECT count(*) INTO result FROM daily_chores WHERE user_id = ANY (owners);
    ELSE
      RAISE EXCEPTION 'unknown achievement metric %', _metric USING ERRCODE = '22023';
  END CASE;
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_achievement_reward(_achievement_id text, _tier text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  uid uuid := auth.uid();
  rule record;
  days integer;
  already integer;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  -- _tier is kept for older app versions and ignored: the rule sets the tier.
  SELECT * INTO rule FROM public.achievement_rule(_achievement_id);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid achievement id';
  END IF;

  IF public.achievement_progress(uid, rule.metric) < rule.target THEN
    RETURN jsonb_build_object('inserted', false, 'granted_days', 0, 'eligible', false);
  END IF;

  -- One claim at a time per user, so parallel claims cannot pass the 7-day cap together.
  PERFORM pg_advisory_xact_lock(hashtextextended('achievement_rewards:' || uid::text, 0));

  INSERT INTO public.achievement_rewards (user_id, achievement_id)
  VALUES (uid, _achievement_id)
  ON CONFLICT (user_id, achievement_id) DO NOTHING;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('inserted', false, 'granted_days', 0, 'eligible', true);
  END IF;

  days := CASE rule.tier WHEN 'bronze' THEN 1 WHEN 'silver' THEN 2 WHEN 'gold' THEN 3 WHEN 'diamond' THEN 5 END;

  SELECT coalesce(sum(granted_days), 0) INTO already
  FROM public.achievement_rewards
  WHERE user_id = uid;

  IF already + days > 7 THEN
    days := 0;
  END IF;

  IF days > 0 THEN
    UPDATE public.achievement_rewards
    SET granted_days = days
    WHERE user_id = uid AND achievement_id = _achievement_id;
    PERFORM public.grant_premium_days(uid, days);
  END IF;

  RETURN jsonb_build_object('inserted', true, 'granted_days', days, 'eligible', true);
END;
$$;

REVOKE ALL ON FUNCTION public.achievement_rule(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.achievement_progress(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.achievement_rule(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.achievement_progress(uuid, text) TO service_role;

REVOKE ALL ON FUNCTION public.claim_achievement_reward(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_achievement_reward(text, text) TO authenticated, service_role;
