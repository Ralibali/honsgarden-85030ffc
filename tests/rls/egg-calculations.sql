-- Endast mot en isolerad testdatabas. Testa verkliga roller, RPC och RLS.
BEGIN;

INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at, aud, role)
VALUES
  ('eeee0001-0000-4000-8000-000000000001', 'egg-a@test.local', '', now(), 'authenticated', 'authenticated'),
  ('eeee0001-0000-4000-8000-000000000002', 'egg-b@test.local', '', now(), 'authenticated', 'authenticated');

INSERT INTO public.flocks (id, user_id, name) VALUES
  ('eeee0002-0000-4000-8000-000000000001', 'eeee0001-0000-4000-8000-000000000001', 'Testflock A');

SET LOCAL ROLE anon;
DO $$
BEGIN
  BEGIN
    PERFORM 1 FROM public.egg_calculations;
    RAISE EXCEPTION 'Anonym läsning tillåten';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.save_egg_calculation('eeee0001-0000-4000-8000-000000000001',
      'eeee0003-0000-4000-8000-000000000001', NULL, CURRENT_DATE, NULL, false, 4, 5, 120, 45, 3);
    RAISE EXCEPTION 'Anonymt sparande tillåtet';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    DELETE FROM public.egg_calculations WHERE user_id = 'eeee0001-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'Anonym radering tillåten';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

RESET ROLE;
SET LOCAL request.jwt.claim.sub = 'eeee0001-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
DO $$
DECLARE
  flock uuid := 'eeee0002-0000-4000-8000-000000000001';
  draft uuid := 'eeee0003-0000-4000-8000-000000000001';
  original public.egg_calculations;
  retried public.egg_calculations;
BEGIN
  original := public.save_egg_calculation(auth.uid(), draft, NULL, CURRENT_DATE, flock, false, 4, 5, 120, 45, 3);
  retried := public.save_egg_calculation(auth.uid(), draft, NULL, CURRENT_DATE, flock, false, 4, 5, 120, 45, 3);
  IF retried IS DISTINCT FROM original OR NOT EXISTS (
    SELECT 1 FROM public.egg_calculations
    WHERE user_id = auth.uid() AND flock_id = flock AND draft_id = draft AND hen_count = 4
  ) THEN RAISE EXCEPTION 'Egen kalkyl saknas eller dubbel bekräftelse gav olika resultat'; END IF;

  BEGIN
    UPDATE public.egg_calculations SET hen_count = 7 WHERE user_id = auth.uid();
    RAISE EXCEPTION 'Direkt ändring utanför sparfunktionen tillåten';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

RESET ROLE;
SET LOCAL request.jwt.claim.sub = 'eeee0001-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
DO $$
DECLARE
  other_account uuid := 'eeee0001-0000-4000-8000-000000000001';
  other_flock uuid := 'eeee0002-0000-4000-8000-000000000001';
  draft uuid := 'eeee0003-0000-4000-8000-000000000002';
BEGIN
  IF EXISTS (SELECT 1 FROM public.egg_calculations WHERE user_id = other_account) THEN
    RAISE EXCEPTION 'Annans kalkyl synlig';
  END IF;
  DELETE FROM public.egg_calculations WHERE user_id = other_account;
  IF FOUND THEN RAISE EXCEPTION 'Annans kalkyl gick att radera'; END IF;

  BEGIN
    PERFORM public.save_egg_calculation(other_account, draft, NULL, CURRENT_DATE, NULL, false, 4, 5, 120, 45, 3);
    RAISE EXCEPTION 'Fel konto godkändes';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Fel konto.' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.save_egg_calculation(auth.uid(), draft, NULL, CURRENT_DATE, other_flock, false, 4, 5, 120, 45, 3);
    RAISE EXCEPTION 'Annans flock godkändes';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Välj en egen flock.' THEN RAISE; END IF;
  END;

  PERFORM public.save_egg_calculation(auth.uid(), draft, NULL, CURRENT_DATE, NULL, false, 4, 5, 120, 45, 3);
  DELETE FROM public.egg_calculations WHERE user_id = auth.uid() AND draft_id = draft;
  IF NOT FOUND THEN RAISE EXCEPTION 'Egen kalkyl gick inte att radera'; END IF;
END $$;

RESET ROLE;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.egg_calculations
    WHERE user_id = 'eeee0001-0000-4000-8000-000000000001'
      AND draft_id = 'eeee0003-0000-4000-8000-000000000001' AND hen_count = 4
  ) THEN RAISE EXCEPTION 'Konto A påverkades av konto B'; END IF;
END $$;
ROLLBACK;
