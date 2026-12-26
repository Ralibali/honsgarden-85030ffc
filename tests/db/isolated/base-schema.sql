-- Tables and functions that existed before the first migration in this
-- repository. They were created outside version control, so this file
-- rebuilds the smallest version that the later migrations accept: the
-- current columns from src/integrations/supabase/types.ts, minus every column
-- a later migration adds. It is a test fixture, not the production schema.

create or replace function public.update_updated_at_column()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end $$;

create type public.app_role as enum ('admin', 'user');

create table public.profiles (
  created_at timestamptz not null default now(),
  display_name text,
  email text,
  id uuid primary key default gen_random_uuid(),
  preferences jsonb not null default '{}'::jsonb,
  subscription_status text not null default 'free',
  updated_at timestamptz not null default now(),
  user_id uuid unique not null
);
alter table public.profiles enable row level security;

create table public.hens (
  birth_date date,
  breed text,
  color text,
  created_at timestamptz not null default now(),
  id uuid primary key default gen_random_uuid(),
  is_active boolean not null default true,
  name text not null,
  notes text,
  updated_at timestamptz not null default now(),
  user_id uuid not null
);
alter table public.hens enable row level security;

create table public.egg_logs (
  count integer not null default 0,
  created_at timestamptz not null default now(),
  date date not null default current_date,
  id uuid primary key default gen_random_uuid(),
  notes text,
  user_id uuid not null
);
alter table public.egg_logs enable row level security;

create table public.feed_records (
  amount_kg numeric,
  cost numeric,
  created_at timestamptz not null default now(),
  date date not null default current_date,
  feed_type text,
  id uuid primary key default gen_random_uuid(),
  notes text,
  user_id uuid not null
);
alter table public.feed_records enable row level security;

create table public.hatchings (
  created_at timestamptz not null default now(),
  egg_count integer not null default 0,
  expected_hatch_date date,
  hatched_count integer,
  id uuid primary key default gen_random_uuid(),
  notes text,
  start_date date not null,
  status text not null default 'incubating',
  updated_at timestamptz not null default now(),
  user_id uuid not null
);
alter table public.hatchings enable row level security;

create table public.health_logs (
  created_at timestamptz not null default now(),
  date date not null default current_date,
  description text,
  hen_id uuid,
  id uuid primary key default gen_random_uuid(),
  type text,
  user_id uuid not null
);
alter table public.health_logs enable row level security;

create table public.transactions (
  amount numeric not null,
  category text,
  created_at timestamptz not null default now(),
  date date not null default current_date,
  description text,
  id uuid primary key default gen_random_uuid(),
  type text not null default 'expense',
  user_id uuid not null
);
alter table public.transactions enable row level security;

create table public.feedback (
  created_at timestamptz not null default now(),
  id uuid primary key default gen_random_uuid(),
  message text not null,
  status text not null default 'open',
  user_id uuid not null
);
alter table public.feedback enable row level security;

create table public.egg_sale_review_tokens (
  booking_id uuid not null,
  created_at timestamptz not null default now(),
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null,
  seller_user_id uuid not null,
  token text not null,
  used_at timestamptz
);
alter table public.egg_sale_review_tokens enable row level security;

create table public.egg_sale_waitlist (
  created_at timestamptz not null default now(),
  customer_email text,
  customer_name text not null,
  customer_phone text,
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null,
  notified_at timestamptz,
  packs_wanted integer not null default 1,
  seller_user_id uuid not null
);
alter table public.egg_sale_waitlist enable row level security;

create table public.pitch_leads (
  created_at timestamptz not null default now(),
  email text,
  id uuid primary key default gen_random_uuid(),
  location text,
  packs text,
  phone text,
  pitch text,
  price text,
  source text,
  user_agent text
);
alter table public.pitch_leads enable row level security;

create table public.user_notifications (
  body text,
  created_at timestamptz not null default now(),
  id uuid primary key default gen_random_uuid(),
  link text,
  metadata jsonb,
  read_at timestamptz,
  title text not null,
  type text not null default 'info',
  user_id uuid not null
);
alter table public.user_notifications enable row level security;

create table public.community_posts (
  category text not null default 'general',
  contact_info text,
  content text not null,
  created_at timestamptz not null default now(),
  id uuid primary key default gen_random_uuid(),
  image_url text,
  is_pinned boolean not null default false,
  is_sold boolean not null default false,
  location text,
  price numeric,
  title text not null,
  updated_at timestamptz not null default now(),
  user_id uuid not null
);
alter table public.community_posts enable row level security;

create table public.community_comments (
  content text not null,
  created_at timestamptz not null default now(),
  id uuid primary key default gen_random_uuid(),
  image_url text,
  post_id uuid not null,
  user_id uuid not null
);
alter table public.community_comments enable row level security;

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  role public.app_role not null default 'user',
  user_id uuid not null,
  unique (user_id, role)
);
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
