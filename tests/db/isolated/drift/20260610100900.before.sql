-- Production published client_error_logs for realtime outside the
-- repository. This migration removes it again.
alter publication supabase_realtime add table public.client_error_logs;
