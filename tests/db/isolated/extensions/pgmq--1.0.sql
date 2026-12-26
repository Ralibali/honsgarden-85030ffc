-- Test stand-in for pgmq. All queues share one table.
create schema if not exists pgmq;
create table if not exists pgmq.queues (queue_name text primary key);
create table if not exists pgmq.messages (
  queue_name text not null references pgmq.queues on delete cascade,
  msg_id bigserial primary key,
  read_ct integer not null default 0,
  enqueued_at timestamptz not null default now(),
  vt timestamptz not null default now(),
  message jsonb
);
create type pgmq.message_record as (
  msg_id bigint, read_ct integer, enqueued_at timestamptz, vt timestamptz, message jsonb
);
create or replace function pgmq.create(queue_name text) returns void language sql as $$
  insert into pgmq.queues values (queue_name) on conflict do nothing
$$;
create or replace function pgmq.send(queue_name text, msg jsonb, delay integer default 0)
returns setof bigint language sql as $$
  insert into pgmq.messages (queue_name, message, vt)
  values (queue_name, msg, now() + make_interval(secs => delay)) returning msg_id
$$;
create or replace function pgmq.read(queue_name text, vt integer, qty integer)
returns setof pgmq.message_record language sql as $$
  update pgmq.messages m set read_ct = m.read_ct + 1, vt = now() + make_interval(secs => read.vt)
  where m.msg_id in (
    select msg_id from pgmq.messages
    where messages.queue_name = read.queue_name and messages.vt <= now()
    order by msg_id limit qty for update skip locked
  )
  returning m.msg_id, m.read_ct, m.enqueued_at, m.vt, m.message
$$;
create or replace function pgmq.delete(queue_name text, msg_id bigint) returns boolean language sql as $$
  with d as (delete from pgmq.messages m where m.queue_name = delete.queue_name and m.msg_id = delete.msg_id returning 1)
  select exists (select 1 from d)
$$;
