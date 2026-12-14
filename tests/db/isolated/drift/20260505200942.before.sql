-- 20260503000100 already created a policy with this name. Production has one
-- copy; the repository records both. Drop the first so this one can run.
drop policy if exists "Users can insert own notifications" on public.user_notifications;
