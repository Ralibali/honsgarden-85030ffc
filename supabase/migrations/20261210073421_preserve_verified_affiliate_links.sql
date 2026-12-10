-- Feed URLs are complete, verified links, often with a material-specific a=.
-- Preserve them instead of rebuilding them from advertiser/program identifiers.
-- This does not rewrite existing product rows or require historical data changes.
CREATE OR REPLACE FUNCTION public.update_affiliate_url()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.product_url IS NOT NULL AND NEW.advertiser_id IS NOT NULL THEN
    IF NULLIF(BTRIM(NEW.affiliate_url), '') IS NULL THEN
      -- A stable feed URL may legitimately remain the same when ProductUrl
      -- changes. A row trigger cannot tell "omitted" from "supplied unchanged".
      -- Manual edits must explicitly clear the link to request a legacy rebuild.
      NEW.affiliate_url := public.build_affiliate_url(NEW.advertiser_id, NEW.product_url);
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
