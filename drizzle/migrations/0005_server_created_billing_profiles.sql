-- Signup and profile repair already run in verified SECURITY DEFINER functions.
REVOKE INSERT ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
