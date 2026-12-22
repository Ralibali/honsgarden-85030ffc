-- Incoming declarations only. Payment, cancellation and retention decisions are separate.
begin;
create table public.web_withdrawal_notices (
  request_id uuid primary key,
  received_at timestamptz not null default clock_timestamp(),
  customer_name text not null check (char_length(customer_name) between 1 and 120),
  agreement text not null check (char_length(agreement) between 1 and 240),
  product text not null check (product = 'Hönsgården Premium'),
  statement text not null check (char_length(statement) between 1 and 600),
  receipt_format text not null check (receipt_format = 'text-file'),
  handled_at timestamptz,
  constraint handled_after_receipt check (handled_at is null or handled_at >= received_at)
);
alter table public.web_withdrawal_notices enable row level security;
revoke all on public.web_withdrawal_notices from public, anon, authenticated, service_role;
grant insert (request_id,customer_name,agreement,product,statement,receipt_format),
  select, update (handled_at) on public.web_withdrawal_notices to service_role;
create index pending_web_withdrawals on public.web_withdrawal_notices (received_at) where handled_at is null;
commit;
