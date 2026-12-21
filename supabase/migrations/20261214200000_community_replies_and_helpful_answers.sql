-- Community threads use the existing comments table and existing SELECT policies.
-- Restrictive INSERT policy also guards installations with older permissive policies.
alter table public.community_comments enable row level security;
create policy "Members reply to visible posts" on public.community_comments
  for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.community_posts p where p.id = community_comments.post_id
  ));
create policy "Reply inserts require their author and visible post" on public.community_comments
  as restrictive for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.community_posts p where p.id = community_comments.post_id
  ));

-- Existing comment editing must not be able to move a reply or impersonate its
-- author. Moderators retain their existing content-editing permissions.
create or replace function public.community_comment_preserve_identity()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if current_user = 'authenticated' and (
    new.id is distinct from old.id or new.post_id is distinct from old.post_id
    or new.user_id is distinct from old.user_id or new.created_at is distinct from old.created_at
  ) then
    raise exception 'Ett svar kan inte byta inlägg eller författare.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.community_comment_preserve_identity() from public, anon, authenticated;
create trigger protect_community_comment_identity before update on public.community_comments
  for each row execute function public.community_comment_preserve_identity();

-- The composite FK is the database guarantee that the chosen reply belongs to
-- this exact post. A single-column comment FK would allow cross-thread choices.
create unique index community_comments_post_id_id_unique on public.community_comments(post_id, id);
create table public.community_helpful_answers (
  post_id uuid primary key references public.community_posts(id) on delete cascade,
  comment_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint community_helpful_answers_comment_post_fkey
    foreign key (post_id, comment_id) references public.community_comments(post_id, id) on delete cascade
);
alter table public.community_helpful_answers enable row level security;
revoke all on public.community_helpful_answers from public, anon;
grant select, insert, update, delete on public.community_helpful_answers to authenticated;
grant all on public.community_helpful_answers to service_role;

create policy "Members read helpful answers on visible posts" on public.community_helpful_answers
  for select to authenticated using (exists (
    select 1 from public.community_posts p where p.id = community_helpful_answers.post_id
  ));
create policy "Post authors choose a helpful answer" on public.community_helpful_answers
  for insert to authenticated with check (user_id = (select auth.uid()) and exists (
    select 1 from public.community_posts p where p.id = community_helpful_answers.post_id and p.user_id = (select auth.uid())
  ));
create policy "Post authors change their helpful answer" on public.community_helpful_answers
  for update to authenticated using (user_id = (select auth.uid()) and exists (
    select 1 from public.community_posts p where p.id = community_helpful_answers.post_id and p.user_id = (select auth.uid())
  )) with check (user_id = (select auth.uid()) and exists (
    select 1 from public.community_posts p where p.id = community_helpful_answers.post_id and p.user_id = (select auth.uid())
  ));
create policy "Post authors remove their helpful answer" on public.community_helpful_answers
  for delete to authenticated using (user_id = (select auth.uid()) and exists (
    select 1 from public.community_posts p where p.id = community_helpful_answers.post_id and p.user_id = (select auth.uid())
  ));
