-- 20260427092000 and this migration create the same policy. Production has
-- one copy; the repository records both. Drop the first so the second can run.
drop policy if exists "Anyone can create valid egg sale bookings" on public.public_egg_sale_bookings;
