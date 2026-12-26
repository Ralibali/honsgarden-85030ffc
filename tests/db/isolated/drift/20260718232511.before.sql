-- Production added these listing columns outside the repository. This
-- migration grants anon access to them, so they must exist first. Types
-- follow src/integrations/supabase/types.ts.
alter table public.public_egg_sale_listings
  add column if not exists stock_packs integer not null default 0,
  add column if not exists stock_source text not null default 'manual',
  add column if not exists auto_publish boolean not null default false,
  add column if not exists regular_customer_threshold integer not null default 3;
